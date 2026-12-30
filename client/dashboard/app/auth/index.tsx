import { fetchUser, isWpError, logoutUser, User } from '@automattic/api-core';
import { clearQueryClient, disablePersistQueryClient } from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { captureException, setUser } from '@automattic/calypso-sentry';
import { isSupportUserSession } from '@automattic/calypso-support-session';
import { browserLocation } from '@automattic/calypso-url';
import { magnificentNonEnLocales } from '@automattic/i18n-utils';
import {
	hashKey,
	useQuery,
	useQueryClient,
	type QueryCacheNotifyEvent,
	type MutationCacheNotifyEvent,
	type QueryFunctionContext,
	QueryClient,
} from '@tanstack/react-query';
import { createContext, useContext, useMemo, useEffect, useRef, useCallback } from 'react';
import { stripChatGPTSettingsCallback } from '../../account/social-logins/callback';
import { wpcomLink } from '../../utils/link';
import { bumpStat } from '../analytics';
import { navigationStore } from '../navigation-blocker/navigation-blocker-store';
import { OAUTH_CALLBACK_PATH } from './oauth-callback';
import { getSavedToken, markOAuthFlow } from './token-storage';
import type { WPError } from '@automattic/api-core';

export const AUTH_QUERY_KEY = [ 'auth', 'user' ];

/**
 * Patches the current user so `useAuth()` consumers see a change straight away, then
 * refetches it from `/me` to confirm.
 */
export function updateCurrentUser( queryClient: QueryClient, changes: Partial< User > ) {
	queryClient.setQueryData< User >( AUTH_QUERY_KEY, ( user ) => user && { ...user, ...changes } );
	queryClient.invalidateQueries( { queryKey: AUTH_QUERY_KEY } );
}

const BOOTSTRAP_ERROR_MESSAGE = 'Failed to bootstrap user object';

const AUTH_BOUNCE_COUNT_KEY = 'wpcom_auth_bounce_count';

const AUTH_LOOP_WINDOW_MS = 30 * 1000;

// Cap the reported loop count (reported as "10+") so a runaway loop can't
// inflate stat cardinality.
const AUTH_LOOP_MAX_COUNT = 10;

interface AuthBounceRecord {
	count: number;
	at: number;
}

// bumpStat when we have a login redirect loop.
// We track the time of the last bounce, and if it was within a window we count
// it towards our loop count. This is more reliable than clearing the counter on
// successful auth, because how do we know when it is safe to clear the count?
// It could be that immediately after successful auth, the very next API returns
// 401 and causes a bounce, yet we would have already cleared the count.
function trackAuthBounceLoop() {
	try {
		const now = Date.now();
		const previousRecord = readRecentAuthBounce( now );
		const count = previousRecord ? previousRecord.count + 1 : 1;

		window.sessionStorage.setItem(
			AUTH_BOUNCE_COUNT_KEY,
			JSON.stringify( { count, at: now } satisfies AuthBounceRecord )
		);

		if ( count >= 2 ) {
			const value = count >= AUTH_LOOP_MAX_COUNT ? `${ AUTH_LOOP_MAX_COUNT }+` : String( count );
			bumpStat( 'dashboard-auth-loop', value );
		}
	} catch {
		// sessionStorage can be unavailable in private contexts or JSON.parse may fail.
	}
}

function readRecentAuthBounce( now: number ): AuthBounceRecord | null {
	const storedRecord: unknown = JSON.parse(
		window.sessionStorage.getItem( AUTH_BOUNCE_COUNT_KEY ) ?? 'null'
	);
	const record = isAuthBounceRecord( storedRecord ) ? storedRecord : null;
	return record !== null && now - record.at < AUTH_LOOP_WINDOW_MS ? record : null;
}

function hasRecentAuthBounce(): boolean {
	try {
		return readRecentAuthBounce( Date.now() ) !== null;
	} catch {
		return false;
	}
}

function isAuthBounceRecord( value: unknown ): value is AuthBounceRecord {
	return (
		typeof value === 'object' &&
		value !== null &&
		'count' in value &&
		typeof value.count === 'number' &&
		'at' in value &&
		typeof value.at === 'number'
	);
}

/**
 * Whether the session behind the current page can still authenticate.
 *
 * `unknown` is separate from `dead` so a caller can choose not to act on a
 * guess.
 */
export type SessionState = 'alive' | 'dead' | 'unknown';

export const SESSION_STATE_QUERY_KEY = [ 'auth', 'session-state' ];

/**
 * Requesting the current user is the only way to tell a dead session from an
 * account that merely lacks a permission: the failing request reports both the
 * same way.
 */
export const sessionStateQuery = () => ( {
	queryKey: SESSION_STATE_QUERY_KEY,
	queryFn: (): Promise< SessionState > =>
		fetchUser().then(
			() => 'alive' as const,
			( error: unknown ) =>
				isWpError( error ) &&
				( error.statusCode === 401 || error.error === 'authorization_required' )
					? ( 'dead' as const )
					: ( 'unknown' as const )
		),
	retry: false,
	// Without this the query is parked in `pending` while the browser is offline,
	// and callers waiting on a verdict never get one.
	networkMode: 'always' as const,
	// One answer serves the whole page: a dead session fails every request alike.
	staleTime: Infinity,
	meta: { persist: false },
} );

export function useSessionStateQuery() {
	return useQuery( sessionStateQuery() );
}

function getOAuthAuthorizeUrl( {
	state,
	next = '',
	isLogout = false,
}: {
	state: string;
	next?: string;
	isLogout?: boolean;
} ): string {
	const redirectUri = new URL( OAUTH_CALLBACK_PATH, window.location.origin );

	if ( next ) {
		redirectUri.search = new URLSearchParams( { next } ).toString();
	}

	const authUri = new URL( 'https://public-api.wordpress.com/oauth2/authorize' );
	authUri.search = new URLSearchParams( {
		response_type: 'token',
		client_id: String( config( 'oauth_client_id' ) ),
		redirect_uri: redirectUri.toString(),
		scope: 'global',
		blog_id: '0',
		state,
		...( isLogout === true ? { implicit: 'false' } : {} ),
	} ).toString();

	return authUri.toString();
}

function redirectToOAuth() {
	const state = crypto.randomUUID();
	sessionStorage.setItem( 'wpcom_oauth_state', state );
	markOAuthFlow();

	browserLocation.replace(
		getOAuthAuthorizeUrl( {
			state,
			next: stripChatGPTSettingsCallback( window.location.pathname + window.location.search ),
		} )
	);
}

/**
 * The token an OAuth dashboard sends with every request. Must run before the support session
 * replaces localStorage, which would hide a saved token.
 */
export function getOAuthToken(): string | undefined {
	return config.isEnabled( 'oauth' ) ? getSavedToken() : undefined;
}

/**
 * Sends an OAuth dashboard to get a token. Returns true when it redirects.
 *
 * A support session can load the user without a token, so a failed user request can't be the
 * only thing that starts the OAuth flow: endpoints that only accept OAuth requests would then
 * refuse a session that otherwise looks signed in.
 */
export function requestOAuthToken(): boolean {
	if ( ! config.isEnabled( 'oauth' ) ) {
		return false;
	}

	// A recent bounce means the last trip through OAuth came back without a token, so another one would loop.
	if ( hasRecentAuthBounce() ) {
		return false;
	}

	try {
		redirectToOAuth();
	} catch {
		// Storage can be unavailable; the user fetch below reports the problem instead.
		return false;
	}

	trackAuthBounceLoop();
	bumpStat( 'dashboard-auth', 'bounce:no-token' );
	return true;
}

interface AuthContextType {
	user: User;
	logout: () => Promise< void >;
}
export const AuthContext = createContext< AuthContextType | undefined >( undefined );

function shouldUseBootstrap(): boolean {
	// In support user session the `currentUser` refers to the wrong person so we should request
	// the user object. Note we do not check `isSupportNextSession()` because in "next" support
	// sessions the server does bootstrap the correct `currentUser`.
	return ! isSupportUserSession() && config.isEnabled( 'wpcom-user-bootstrap' );
}

export async function loadInitialUser(): Promise< User > {
	if ( shouldUseBootstrap() ) {
		if ( window.currentUser ) {
			return window.currentUser;
		}
		throw new Error( BOOTSTRAP_ERROR_MESSAGE );
	}

	return fetchUser();
}

/**
 * The bootstrapped `window.currentUser` is only fresh on page load, so once the cache holds a
 * user every later fetch goes to `/me`.
 */
export function authQueryFn( { client, queryKey }: QueryFunctionContext ): Promise< User > {
	if ( client.getQueryData< User >( queryKey ) ) {
		return fetchUser();
	}
	return loadInitialUser();
}

function getAuthErrorReason( error: unknown ): string {
	if ( error instanceof Error && error.message === BOOTSTRAP_ERROR_MESSAGE ) {
		return 'bootstrap';
	}
	if (
		isWpError( error ) &&
		( error.error === 'authorization_required' || error.statusCode === 401 )
	) {
		return 'unauthorized';
	}
	return 'error';
}

/**
 * This component:
 * 1. Fetches and provides auth data via context
 * 2. Handles authentication checking
 * 3. Shows nothing during loading (falls back to the HTML loading screen)
 * 4. Redirects to login if unauthorized
 */
export function AuthProvider( { children }: { children: React.ReactNode } ) {
	const authErrorHandled = useRef( false );
	const queryClient = useQueryClient();
	const {
		data: user,
		isLoading: userIsLoading,
		isError: userIsError,
		error: userError,
	} = useQuery( {
		queryKey: AUTH_QUERY_KEY,
		queryFn: authQueryFn,
		staleTime: 30 * 60 * 1000, // Consider auth valid for 30 minutes
		retry: false, // Don't retry on 401 errors
		meta: {
			persist: false,
		},
	} );

	const value = useMemo( () => {
		if ( ! user ) {
			return undefined;
		}

		return {
			user,
			logout: () => logout( user ),
		};
	}, [ user ] );

	const handleAuthError = useCallback( ( reason: string ) => {
		// Prevents repeated calls to redirect
		if ( authErrorHandled.current ) {
			return;
		}

		authErrorHandled.current = true;

		bumpStat( 'dashboard-auth', `bounce:${ reason }` );
		trackAuthBounceLoop();

		if ( config.isEnabled( 'oauth' ) ) {
			redirectToOAuth();
			return;
		}

		const currentPath = stripChatGPTSettingsCallback( window.location.href );
		const path = config( 'wpcom_login_url' ) || wpcomLink( '/log-in' );
		const loginUrl = `${ path }?redirect_to=${ encodeURIComponent( currentPath ) }`;
		browserLocation.assign( loginUrl );
	}, [] );

	// Subscribe to network errors and when errors occur due to being logged
	// out, redirect the user to the log in screen.
	useEffect( () => {
		const isAuthError = ( { statusCode, error = '' }: WPError ) => {
			return statusCode === 401 && [ 'authorization_required', 'rest_forbidden' ].includes( error );
		};

		const handleEvent = ( event: MutationCacheNotifyEvent | QueryCacheNotifyEvent ) => {
			// Errors fetching the user object itself are handled (and classified) below.
			if ( 'query' in event && event.query.queryHash === hashKey( AUTH_QUERY_KEY ) ) {
				return;
			}

			if (
				event.type === 'updated' &&
				event.action.type === 'error' &&
				isWpError( event.action.error ) &&
				isAuthError( event.action.error )
			) {
				handleAuthError( 'expired' );
			}
		};
		const unsubMutationCache = queryClient.getMutationCache().subscribe( handleEvent );
		const unsubQueryCache = queryClient.getQueryCache().subscribe( handleEvent );
		return () => {
			unsubMutationCache();
			unsubQueryCache();
		};
	}, [ queryClient, handleAuthError ] );

	const successStatBumped = useRef( false );
	useEffect( () => {
		if ( user?.ID ) {
			setUser( { id: user.ID.toString() } );

			if ( ! successStatBumped.current ) {
				successStatBumped.current = true;
				bumpStat( 'dashboard-auth', shouldUseBootstrap() ? 'success:bootstrap' : 'success:fetch' );
			}
		}
	}, [ user ] );

	// Before the user has loaded, any error fetching it is fatal. After that, a failed refetch
	// keeps the cached user unless the session is no longer authorized.
	const authErrorReason = userIsError ? getAuthErrorReason( userError ) : null;
	if ( authErrorReason && ( ! user || authErrorReason === 'unauthorized' ) ) {
		if ( typeof window !== 'undefined' ) {
			handleAuthError( authErrorReason );
		}
		return null;
	}

	if ( userIsLoading || ! user ) {
		return null;
	}

	return <AuthContext.Provider value={ value }>{ children }</AuthContext.Provider>;
}

/**
 * Ends the user's session and returns where to send them afterwards. Priority:
 *
 * 1. OAuth dashboards with no static logout_url: redirect through the OAuth flow with
 *    implicit=false, allowing the user to switch accounts.
 * 2. always_use_logout_url: force the static logout_url from config.
 * 3. user.logout_URL: end the WordPress.com session that the cookie belongs to.
 * 4. Fallback: the static logout_url from config, or the dashboard root.
 */
async function endSession( user: User ): Promise< string > {
	let configLogoutUrl = config( 'logout_url' ) as string | false;

	// Apply locale subdomain to static logout URLs (e.g., |subdomain|wordpress.com)
	if ( configLogoutUrl ) {
		const subdomain = magnificentNonEnLocales.includes( user.language ) ? user.language + '.' : '';
		configLogoutUrl = configLogoutUrl.replace( '|subdomain|', subdomain );
	}

	if ( config.isEnabled( 'oauth' ) && ! configLogoutUrl ) {
		return getAccountChooserUrl();
	}
	if ( config.isEnabled( 'always_use_logout_url' ) && configLogoutUrl ) {
		return configLogoutUrl;
	}
	if ( user.logout_URL ) {
		return await endWpcomSession( user.logout_URL );
	}
	return configLogoutUrl || window.location.origin;
}

function getAccountChooserUrl(): string {
	const state = crypto.randomUUID();
	sessionStorage.setItem( 'wpcom_oauth_state', state );
	markOAuthFlow();

	return getOAuthAuthorizeUrl( { state, isLogout: true } );
}

async function endWpcomSession( logoutUrl: string ): Promise< string > {
	try {
		const { redirect_to } = await logoutUser( {
			logout_nonce: new URL( logoutUrl ).searchParams.get( '_wpnonce' ) ?? '',
			client_id: String( config( 'wpcom_signup_id' ) ),
			client_secret: String( config( 'wpcom_signup_key' ) ),
		} );
		return redirect_to || wpcomLink( '/log-in' );
	} catch {
		return logoutUrl;
	}
}

const SESSION_CLEANUP_TIMEOUT_MS = 3000;

/**
 * Leaves the dashboard once the session is over, dropping what this browser stored for
 * the user. The dashboard cannot render without a session, so this is a full page load.
 *
 * It never rejects and always navigates: someone whose session has already ended must
 * not be left on a page they cannot use because the cleanup failed or stalled.
 *
 * `leave` defaults to a plain page load. Pass one to navigate another way, e.g. past
 * the router's blockers.
 */
export async function redirectAfterSessionEnd(
	destination: string,
	leave: ( href: string ) => void = ( href ) => {
		browserLocation.assign( href );
	}
): Promise< void > {
	let timeout: ReturnType< typeof setTimeout > | undefined;
	await Promise.race( [
		clearLocalSession(),
		new Promise( ( resolve ) => {
			timeout = setTimeout( resolve, SESSION_CLEANUP_TIMEOUT_MS );
		} ),
	] );
	clearTimeout( timeout );

	leave( destination );
}

// Each step runs on its own, so one failing doesn't skip the rest: leaving matters more
// than what is left behind.
async function clearLocalSession(): Promise< void > {
	try {
		disablePersistQueryClient();
	} catch ( error ) {
		captureException( error );
	}

	try {
		clearQueryClient();
	} catch ( error ) {
		captureException( error );
	}

	try {
		// Dynamically import Calypso v1 cleanup code because it includes a number
		// of dependencies we don't want included in the Hosting Dashboard bundle.
		const { disablePersistence, clearStore } = await import( 'calypso/lib/user/store' );
		disablePersistence();
		await clearStore();
	} catch ( error ) {
		captureException( error );
	}
}

export async function logout( user: User ): Promise< void > {
	if ( ! navigationStore.confirmLeave() ) {
		return;
	}
	navigationStore.clear();

	await redirectAfterSessionEnd( await endSession( user ) );
}

/**
 * Sends an OAuth dashboard back through WordPress.com's authorize screen, where the user
 * can pick another account. Other dashboards log out instead.
 */
export async function switchAccount( user: User ): Promise< void > {
	if ( ! config.isEnabled( 'oauth' ) ) {
		return logout( user );
	}
	if ( ! navigationStore.confirmLeave() ) {
		return;
	}
	navigationStore.clear();

	await redirectAfterSessionEnd( getAccountChooserUrl() );
}

/**
 * Custom hook to access auth context
 * The user is guaranteed to be available
 */
export function useAuth(): AuthContextType {
	const context = useContext( AuthContext );
	if ( context === undefined ) {
		throw new Error( 'useAuth must be used within an AuthProvider' );
	}
	return context;
}
