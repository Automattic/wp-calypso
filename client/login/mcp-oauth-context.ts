import config from '@automattic/calypso-config';
import { getLanguage, localeRegexString } from '@automattic/i18n-utils';
import {
	getStoredClaudeConnectorRedirect,
	isClaudeConnectorAuthorizeUrl,
} from 'calypso/blocks/login/utils/claude-connector';
import { isFocusedSocialLinkingService } from 'calypso/blocks/login/utils/focused-social-linking';
import { getClaudeConnectReturn } from 'calypso/blocks/login/utils/pending-claude-connect';
import { peekSocialLinkRedirect } from 'calypso/blocks/login/utils/social-link-redirect';
import {
	getMcpOAuthAttempt,
	getUnambiguousParams,
	readMcpOAuthAttempt,
	readMcpOAuthHandoff,
	type McpOAuthAttempt,
} from 'calypso/lib/login/mcp-oauth-attempt';
import { getCurrentUser } from 'calypso/state/current-user/selectors';
import {
	getChatGPTConnectorContext,
	getChatGPTDestinationAttempt,
	isConnectorRedirect,
} from './chatgpt-connector/storage';
import type { Context } from '@automattic/calypso-router';

// Each ROUTE_SET has its own query object. Keep only the bounded projection, outside
// Redux, so a later login cannot inherit a previous page's redirect or callback.
const attempts = new WeakMap< object, McpOAuthAttempt >();

export function getMcpOAuthLoginAttempt( query: unknown ) {
	return query && typeof query === 'object' ? readMcpOAuthAttempt( attempts.get( query ) ) : null;
}

// The earlier deadline wins, so neither can extend the other.
function matchAttempts( original: McpOAuthAttempt | null, current: McpOAuthAttempt | null ) {
	if (
		! original ||
		! current ||
		original.attempt_id !== current.attempt_id ||
		original.integration !== current.integration
	) {
		return null;
	}
	return original.expires < current.expires ? original : current;
}

/**
 * The attempt that an earlier step began on, while this page still belongs to it. Both must still be
 * live and name the same connector.
 */
export function matchMcpOAuthLoginAttempt(
	origin: McpOAuthAttempt | null | undefined,
	query: unknown
) {
	return matchAttempts( readMcpOAuthAttempt( origin ), getMcpOAuthLoginAttempt( query ) );
}

// The login behind the second factor or account link now waiting in Redux, or null when it has no
// attempt or is not the login that was open. Memory only, for analytics only.
let continuing: McpOAuthAttempt | null = null;

/** Call before opening the page that continues a login, which has no address of its own. */
export function continueMcpOAuthLogin( attempt: McpOAuthAttempt | null ) {
	continuing = attempt;
}

// The user step's own address, which signup saves for its return and login takes as a destination.
const STEPPER_USER = new RegExp(
	`^https://wordpress\\.com/setup/[\\w-]+/user(?<locale>/${ localeRegexString })?/?\\?[^\\s#]+$`
);

const STEPPER_STEP = new RegExp(
	`^/setup/([\\w-]+)/([\\w-]+)(?<locale>/${ localeRegexString })?/?\\?[^\\s#]+$`
);

// The patterns check only the shape of a locale. Calypso must also know it.
function matchStepper( pattern: RegExp, url: string ) {
	const match = pattern.exec( url );
	const locale = match?.groups?.locale;
	return ! locale || getLanguage( locale.slice( 1 ) ) ? match : null;
}

// Stepper's user step links to login with its next step as the destination, or with its own page
// from the existing account notice. Accept either only beside the user step that made the link.
function isStepperLogin( redirectTo: string, signupUrl?: string | null ) {
	const [ , flow, step, locale = '' ] = matchStepper( STEPPER_STEP, redirectTo ) ?? [];
	return (
		!! flow && signupUrl === ( step === 'user' ? redirectTo : `/setup/${ flow }/user${ locale }` )
	);
}

function forDestination(
	redirectTo: string,
	service?: string,
	options?: { isStepper?: boolean; mode?: 'peek' | 'signup' }
) {
	if ( options?.isStepper || matchStepper( STEPPER_USER, redirectTo ) ) {
		const params = getUnambiguousParams( redirectTo.slice( redirectTo.indexOf( '?' ) ) );
		if ( ! params || params.has( 'oauth2_redirect' ) ) {
			return null;
		}
		redirectTo = params.get( 'redirect_to' ) ?? '';
	}
	if ( ! isConnectorRedirect( redirectTo ) ) {
		return getMcpOAuthAttempt( redirectTo );
	}
	return service
		? ( getChatGPTConnectorContext( service, redirectTo, options?.mode )?.attempt ?? null )
		: getChatGPTDestinationAttempt( redirectTo );
}

// An abandoned login or signup leaves its destination in storage. Only the departure from this tab
// for the same provider and attempt confirms it. That page has already checked the signup URL that
// a relative Stepper destination needs.
function matchHandoff( saved: McpOAuthAttempt | null, service: string ) {
	return matchAttempts( readMcpOAuthHandoff( service === 'paypal' ? 'other' : service ), saved );
}

function isProviderReturn( search: URLSearchParams, service: string ) {
	// In redirect mode Google sends the code and state without a service parameter.
	const google = service === 'google' && ! search.has( 'service' ) && !! search.get( 'state' );
	return (
		( search.get( 'service' ) === service || google ) &&
		search.has( 'code' ) !== search.has( 'error' ) &&
		Boolean( search.get( 'code' ) ) !== Boolean( search.get( 'error' ) )
	);
}

// Apple posts back to Calypso. The button checks the same pending state before
// consuming it. Only read the client and state here, never copy the response.
function isAppleReturn( search: URLSearchParams, response: unknown ) {
	if (
		! response ||
		typeof response !== 'object' ||
		search.has( 'service' ) ||
		search.has( 'code' ) ||
		search.has( 'error' )
	) {
		return false;
	}
	const { client_id, state } = response as Record< string, unknown >;
	return (
		!! client_id &&
		client_id === config( 'apple_oauth_client_id' ) &&
		!! state &&
		state === window.sessionStorage.getItem( 'siwa_state' )
	);
}

// The buttons exchange the first query even if the user later opens a new signup.
// Match it at entry, before the router replaces the URL. Retain only the service.
const signupReturns = new WeakMap< McpOAuthAttempt, string >();

export function getMcpSignupReturn( attempt?: McpOAuthAttempt | null, service?: string ) {
	const provider = attempt && signupReturns.get( attempt );
	return provider && ( ! service || provider === service ) ? attempt : null;
}

/** Read at entry to the signup user step, before its provider handler consumes the redirect. */
export function getMcpOAuthSignupAttempt(
	querystring: string,
	initialQuery: Record< string, unknown > | null | undefined,
	appleResponse?: unknown
) {
	try {
		const search = getUnambiguousParams( querystring );
		if ( ! search || search.has( 'oauth2_redirect' ) ) {
			return null;
		}
		const apple = isAppleReturn( search, appleResponse );
		if ( apple || search.has( 'code' ) || search.has( 'error' ) ) {
			const service = apple ? 'apple' : ( search.get( 'service' ) ?? 'google' );
			if (
				! apple &&
				( ! [ 'google', 'github', 'paypal', 'claude', 'chatgpt' ].includes( service ) ||
					! isProviderReturn( search, service ) ||
					! initialQuery ||
					[ 'service', 'code', 'error', 'state' ].some(
						( key ) => search.get( key ) !== ( initialQuery[ key ] ?? null )
					) )
			) {
				return null;
			}
			const stored = window.sessionStorage.getItem( 'signup_redirect_to' );
			if ( stored && isReopenedPage() ) {
				return null;
			}
			const destination = stored
				? forDestination( stored, service, { mode: 'signup' } )
				: forDestination( search.get( 'redirect_to' ) ?? '', service );
			const attempt = stored ? matchHandoff( destination, service ) : destination;
			if ( attempt ) {
				signupReturns.set( attempt, service );
			}
			return attempt;
		}
		return forDestination( search.get( 'redirect_to' ) ?? '' );
	} catch {
		return null;
	}
}

function forSocialLink( linkService: string, provider = linkService ) {
	if ( linkService === 'claude' ) {
		return matchHandoff( getMcpOAuthAttempt( getStoredClaudeConnectorRedirect() ), provider );
	}
	const connector = getChatGPTConnectorContext( 'chatgpt' );
	return connector
		? connector.attempt
		: getMcpOAuthAttempt( peekSocialLinkRedirect( linkService ) );
}

// Reload, Back and Forward open an old callback, while the saved records can belong to a newer login.
function isReopenedPage() {
	const [ entry ] = ( performance.getEntriesByType?.( 'navigation' ) ??
		[] ) as PerformanceNavigationTiming[];
	return entry?.type === 'reload' || entry?.type === 'back_forward';
}

// Mirror handleSocialLogin's destination order before it spends the return records.
// A destination without an attempt must not fall through to a different destination.
function forCallback( service: string, linkService?: string ) {
	if ( isReopenedPage() ) {
		return null;
	}
	if ( service !== 'chatgpt' ) {
		const connector = getChatGPTConnectorContext( service );
		if ( connector ) {
			return connector.attempt;
		}
	}
	const redirect = window.sessionStorage.getItem( 'login_redirect_to' );
	const isClaude = service === 'claude' && config.isEnabled( 'sign-in-with-claude' );
	// A Claude signup clears any abandoned connector login before resolving.
	if (
		isClaude &&
		window.sessionStorage.getItem( 'signup_redirect_to' ) &&
		isClaudeConnectorAuthorizeUrl( redirect )
	) {
		return null;
	}
	if ( redirect ) {
		return matchHandoff(
			forDestination( redirect, service, { isStepper: !! matchStepper( STEPPER_STEP, redirect ) } ),
			service
		);
	}
	if ( isClaude ) {
		const claude = getStoredClaudeConnectorRedirect();
		if ( claude ) {
			return matchHandoff( getMcpOAuthAttempt( claude ), service );
		}
	}
	if ( isFocusedSocialLinkingService( linkService ) ) {
		return forSocialLink( linkService, service );
	}
	return service === 'chatgpt' && config.isEnabled( 'sign-in-with-chatgpt' )
		? forSocialLink( service )
		: null;
}

function resolveLoginAttempt( { querystring, query, params, pathname, store, state }: Context ) {
	const search = getUnambiguousParams( querystring );
	if ( ! search || search.has( 'oauth2_redirect' ) ) {
		return null;
	}
	const service = params.socialService;
	const apple = service === 'apple' && isAppleReturn( search, state );
	if (
		service &&
		( ! pathname.startsWith( '/log-in/' + service + '/callback' ) ||
			! ( service === 'apple' ? apple : isProviderReturn( search, service ) ) )
	) {
		return null;
	}
	if ( service === 'claude' && getCurrentUser( store.getState() ) ) {
		// The second trip connects Claude to an already signed-in account. It
		// returns only to the destination saved by awaitClaudeConnectReturn.
		if ( isReopenedPage() ) {
			return null;
		}
		const pending = getClaudeConnectReturn( { clearInvalid: false } );
		return getMcpOAuthAttempt( pending?.redirectTo );
	}
	if ( search.has( 'redirect_to' ) ) {
		if ( ! service && ( search.has( 'code' ) || search.has( 'error' ) ) ) {
			return null;
		}
		return search.get( 'redirect_to' ) === query.redirect_to
			? forDestination( query.redirect_to, service, {
					isStepper: ! service && isStepperLogin( query.redirect_to, search.get( 'signup_url' ) ),
				} )
			: null;
	}
	if ( /^\/log-in\/link\/use(?:\/|$)/.test( pathname ) ) {
		// magicLoginUse moves the original query into history state with page.replace.
		return ! querystring ? getMcpOAuthLoginAttempt( state ) : null;
	}
	const { login, route } = store.getState();
	const link = login?.socialAccountLink;
	if ( service ) {
		// On the Apple callback, login moved the hash into history state
		// and replaced the initial route before rendering the form.
		if ( login?.redirectTo?.original || ( ! apple && route?.query?.initial !== query ) ) {
			return null;
		}
		return forCallback(
			service,
			link?.isLinking && link.email ? link.authInfo?.service : undefined
		);
	}
	// Login omits redirect_to on these in-page transitions. Require an active
	// challenge as well as the immediately preceding page's attempt. That page can
	// be a newer login than the challenge or link, so the two must agree.
	if (
		( params.twoFactorAuthType && login?.twoFactorAuth ) ||
		( params.flow === 'social-connect' && link?.isLinking )
	) {
		return matchMcpOAuthLoginAttempt( continuing, route?.query?.previous );
	}
	if (
		pathname.startsWith( '/log-in/link' ) &&
		( login?.magicLogin?.isFetchingEmail || login?.magicLogin?.requestEmailSuccess )
	) {
		return getMcpOAuthLoginAttempt( route?.query?.previous );
	}
	return null;
}

export function captureMcpOAuthLogin( context: Context ) {
	if ( context.isServerSide ) {
		return;
	}
	try {
		const attempt = resolveLoginAttempt( context );
		if ( attempt ) {
			attempts.set( context.query, attempt );
		}
	} catch {
		// A blocked storage read or unusable hint must never interrupt login.
	}
}
