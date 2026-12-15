import config from '@automattic/calypso-config';
import { browserLocation } from '@automattic/calypso-url';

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

export function startClaudeConnectorAutoStart( redirectTo: unknown, startUrl: string ): boolean {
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
