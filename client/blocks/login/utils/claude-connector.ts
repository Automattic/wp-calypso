import config from '@automattic/calypso-config';
import { browserLocation } from '@automattic/calypso-url';
import { recordMcpOAuthStep } from 'calypso/lib/login/mcp-oauth-step';
import { isClaudeConnectAwaitingLogin } from './pending-claude-connect';
import type { McpOAuthAttempt } from 'calypso/lib/login/mcp-oauth-attempt';

export const CLAUDE_CONNECTOR_REDIRECT_KEY = 'claude_connector_redirect_to';

const CLAUDE_CONNECTOR_ORIGIN = 'https://public-api.wordpress.com';
const CLAUDE_CONNECTOR_PATHS = [ '/oauth2-1/authorize', '/oauth2-1/authorize/' ];
const CLAUDE_REDIRECT_ORIGIN = 'https://claude.ai';

let hasAutoStartedClaudeConnector = false;
let hasRegisteredPageShowListener = false;

function handleClaudeConnectorPageShow( event: PageTransitionEvent ): void {
	if ( event.persisted ) {
		resetClaudeConnectorAutoStart();
	}
}

function hasControlOrSpace( value: string ): boolean {
	for ( let i = 0; i < value.length; i++ ) {
		const code = value.charCodeAt( i );
		if ( code <= 0x20 || code === 0x7f ) {
			return true;
		}
	}
	return false;
}

/**
 * Whether the authorize request answers to Claude. Anyone can write a login URL with the Claude
 * hint in it, so the hint alone must not start Claude for another app's request. The server sends
 * the answer only to a redirect URI registered for the client.
 */
function redirectsToClaude( params: URLSearchParams ): boolean {
	// PHP reads names such as `redirect.uri` and `redirect_uri[]` as redirect_uri too, and the last one wins.
	const names = [ ...params.keys() ].filter( ( name ) => /^\s*redirect.uri/is.test( name ) );
	if ( names.length !== 1 || names[ 0 ] !== 'redirect_uri' ) {
		return false;
	}

	try {
		return new URL( params.get( 'redirect_uri' ) ?? '' ).origin === CLAUDE_REDIRECT_ORIGIN;
	} catch {
		return false;
	}
}

export function isClaudeConnectorAuthorizeUrl( url: unknown ): url is string {
	if ( typeof url !== 'string' || ! url || hasControlOrSpace( url ) ) {
		return false;
	}

	const hashIndex = url.indexOf( '#' );
	const withoutHash = hashIndex === -1 ? url : url.slice( 0, hashIndex );
	const queryIndex = withoutHash.indexOf( '?' );
	if ( queryIndex === -1 ) {
		return false;
	}

	const rawQuery = withoutHash.slice( queryIndex + 1 );
	if ( ! rawQuery.split( '&' ).includes( 'idp_hint=claude' ) ) {
		return false;
	}

	let parsed: URL;
	try {
		parsed = new URL( url );
	} catch {
		return false;
	}

	if (
		parsed.origin !== CLAUDE_CONNECTOR_ORIGIN ||
		parsed.username ||
		parsed.password ||
		! CLAUDE_CONNECTOR_PATHS.includes( parsed.pathname )
	) {
		return false;
	}

	const hints = parsed.searchParams.getAll( 'idp_hint' );
	return hints.length === 1 && hints[ 0 ] === 'claude' && redirectsToClaude( parsed.searchParams );
}

interface ClaudeLoginPage {
	currentQuery?: Record< string, unknown > | null;
	currentRoute?: string | null;
	initialQuery?: Record< string, unknown > | null;
	isJetpack?: boolean;
	isWoo?: boolean;
	oauth2Client?: object | null;
	redirectTo?: string | null;
	socialAccountIsLinking?: boolean;
	socialService?: string | null;
}

const CLAUDE_CALLBACK_ROUTE = '/log-in/claude/callback';

/**
 * The Claude connector request that the login page answers by starting Claude right away, if any.
 */
export function getClaudeConnectorAutoStartRedirect( {
	currentQuery,
	currentRoute,
	initialQuery,
	isJetpack,
	isWoo,
	oauth2Client,
	redirectTo,
	socialAccountIsLinking,
	socialService,
}: ClaudeLoginPage ): string | null {
	if (
		! config.isEnabled( 'sign-in-with-claude' ) ||
		isJetpack ||
		oauth2Client ||
		isWoo ||
		socialAccountIsLinking ||
		socialService === 'claude' ||
		currentQuery?.service === 'claude' ||
		initialQuery?.service === 'claude' ||
		currentRoute?.startsWith( CLAUDE_CALLBACK_ROUTE ) ||
		// They just said they have an account, so let them log in to it.
		isClaudeConnectAwaitingLogin()
	) {
		return null;
	}

	const connectorRedirectTo = redirectTo || currentQuery?.redirect_to;
	return isClaudeConnectorAuthorizeUrl( connectorRedirectTo ) ? connectorRedirectTo : null;
}

/**
 * Whether the login page is a return from Claude whose code or error the Claude button handles.
 * It must be false whenever that button doesn't render, because nothing else handles the return.
 */
export function isClaudeLoginReturn( {
	currentQuery,
	currentRoute,
	initialQuery,
	isJetpack,
	isWoo,
	oauth2Client,
}: ClaudeLoginPage ): boolean {
	return Boolean(
		config.isEnabled( 'signup/social' ) &&
		config.isEnabled( 'sign-in-with-claude' ) &&
		! isJetpack &&
		! oauth2Client &&
		! isWoo &&
		currentRoute?.startsWith( CLAUDE_CALLBACK_ROUTE ) &&
		initialQuery?.service === 'claude' &&
		( initialQuery.code || currentQuery?.error )
	);
}

export function saveClaudeConnectorRedirect( redirectTo: unknown ): boolean {
	if ( typeof window === 'undefined' || ! isClaudeConnectorAuthorizeUrl( redirectTo ) ) {
		return false;
	}

	window.sessionStorage?.setItem( 'login_redirect_to', redirectTo );
	window.sessionStorage?.setItem( CLAUDE_CONNECTOR_REDIRECT_KEY, redirectTo );
	window.sessionStorage?.removeItem( 'signup_redirect_to' );
	return true;
}

export function getStoredClaudeConnectorRedirect(): string | null {
	if ( typeof window === 'undefined' ) {
		return null;
	}

	if ( window.sessionStorage?.getItem( 'signup_redirect_to' ) ) {
		return null;
	}

	const dedicated = window.sessionStorage?.getItem( CLAUDE_CONNECTOR_REDIRECT_KEY );
	if ( isClaudeConnectorAuthorizeUrl( dedicated ) ) {
		return dedicated;
	}

	const loginRedirect = window.sessionStorage?.getItem( 'login_redirect_to' );
	if ( isClaudeConnectorAuthorizeUrl( loginRedirect ) ) {
		return loginRedirect;
	}

	return null;
}

export function getClaudeConnectorFallbackRedirect< T >(
	redirectTo: T,
	service: string | null | undefined
): T | string {
	if ( redirectTo || service !== 'claude' || ! config.isEnabled( 'sign-in-with-claude' ) ) {
		return redirectTo;
	}

	return getStoredClaudeConnectorRedirect() || redirectTo;
}

export function persistStoredClaudeConnectorRedirect(): string | null {
	const redirectTo = getStoredClaudeConnectorRedirect();
	if ( redirectTo && typeof window !== 'undefined' ) {
		window.sessionStorage?.setItem( CLAUDE_CONNECTOR_REDIRECT_KEY, redirectTo );
	}

	return redirectTo;
}

export function clearStoredClaudeConnectorRedirect(): void {
	if ( typeof window === 'undefined' ) {
		return;
	}

	window.sessionStorage?.removeItem( CLAUDE_CONNECTOR_REDIRECT_KEY );
	if ( isClaudeConnectorAuthorizeUrl( window.sessionStorage?.getItem( 'login_redirect_to' ) ) ) {
		window.sessionStorage?.removeItem( 'login_redirect_to' );
	}
}

export function redirectToClaudeConnectorAuthorize( redirectTo: unknown ): boolean {
	if ( typeof window === 'undefined' || ! isClaudeConnectorAuthorizeUrl( redirectTo ) ) {
		return false;
	}

	clearStoredClaudeConnectorRedirect();
	browserLocation.assign( redirectTo );
	return true;
}

export function startClaudeConnectorAutoStart(
	redirectTo: unknown,
	startUrl: string,
	attempt: McpOAuthAttempt | null = null
): boolean {
	if (
		hasAutoStartedClaudeConnector ||
		typeof window === 'undefined' ||
		! startUrl ||
		! isClaudeConnectorAuthorizeUrl( redirectTo )
	) {
		return false;
	}

	hasAutoStartedClaudeConnector = true;
	if ( ! hasRegisteredPageShowListener ) {
		window.addEventListener( 'pageshow', handleClaudeConnectorPageShow );
		hasRegisteredPageShowListener = true;
	}
	saveClaudeConnectorRedirect( redirectTo );
	recordMcpOAuthStep( attempt, {
		step: 'provider_handoff',
		result: 'started',
		method: 'claude',
		entry: 'auto',
	} );
	browserLocation.replace( startUrl );
	return true;
}

export function resetClaudeConnectorAutoStart(): void {
	hasAutoStartedClaudeConnector = false;
	if ( hasRegisteredPageShowListener && typeof window !== 'undefined' ) {
		window.removeEventListener( 'pageshow', handleClaudeConnectorPageShow );
		hasRegisteredPageShowListener = false;
	}
}
