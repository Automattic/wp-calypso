import config from '@automattic/calypso-config';
import {
	getChatGPTFragmentAttempt,
	readMcpOAuthAttempt,
	type McpOAuthAttempt,
} from 'calypso/lib/login/mcp-oauth-attempt';

const AUTHORIZE = 'https://public-api.wordpress.com/oauth2-1/authorize/?chatgpt_resume=';
const REFERENCE = /^[A-Za-z0-9_-]{43}$/;
const KEY = 'chatgpt_connector_redirect_to';
const TTL = 30 * 60 * 1000;

export type ConnectorRequest = { resume: string; redirectTo: string; attempt?: McpOAuthAttempt };

export function getConnectorRequest( search: string ): ConnectorRequest | null {
	const resume = search.slice( '?resume='.length );
	if (
		! config.isEnabled( 'sign-in-with-chatgpt' ) ||
		! search.startsWith( '?resume=' ) ||
		! REFERENCE.test( resume )
	) {
		return null;
	}
	return { resume, redirectTo: AUTHORIZE + resume };
}

/** Remove the dedicated fragment before the router copies it into history and route state. */
export function captureChatGPTConnectorAttempt(): ConnectorRequest | null {
	let request: ConnectorRequest | null = null;
	try {
		const { pathname, search, hash } = window.location;
		if ( pathname !== '/log-in/chatgpt/connector' || ! hash.startsWith( '#oauth2_1_funnel_' ) ) {
			return null;
		}
		request = getConnectorRequest( search );
		const path = pathname + search;
		const state = window.history.state;
		window.history.replaceState( state?.path ? { ...state, path } : state, '', path );
		const attempt = getChatGPTFragmentAttempt( hash );
		// Distinguish a rejected fragment from a reload with no fragment.
		return request && attempt ? { ...request, attempt } : request;
	} catch {
		return request;
	}
}

export function isConnectorRedirect( url: unknown ): boolean {
	return (
		typeof url === 'string' &&
		url.startsWith( AUTHORIZE ) &&
		REFERENCE.test( url.slice( AUTHORIZE.length ) )
	);
}

export function clearChatGPTConnectorRedirect() {
	try {
		window.sessionStorage.removeItem( KEY );
		if ( isConnectorRedirect( window.sessionStorage.getItem( 'login_redirect_to' ) ) ) {
			window.sessionStorage.removeItem( 'login_redirect_to' );
		}
	} catch {
		// Storage can be unavailable on a callback.
	}
}

type ConnectorRecord = {
	redirectTo: string;
	savedAt: number;
	service?: string;
	attempt?: McpOAuthAttempt;
};

function readConnectorRecord(
	mode: 'login' | 'peek' | 'signup' | 'destination' = 'login'
): ConnectorRecord | null {
	if ( typeof window === 'undefined' ) {
		return null;
	}
	if ( ! config.isEnabled( 'sign-in-with-chatgpt' ) ) {
		if ( mode === 'login' ) {
			clearChatGPTConnectorRedirect();
		}
		return null;
	}
	try {
		const raw = window.sessionStorage.getItem( KEY );
		if ( ! raw ) {
			return null;
		}
		const record = JSON.parse( raw );
		const age = Date.now() - record?.savedAt;
		const signup = window.sessionStorage.getItem( 'signup_redirect_to' );
		if (
			typeof record?.savedAt === 'number' &&
			age >= 0 &&
			age < TTL &&
			isConnectorRedirect( record.redirectTo ) &&
			( mode === 'destination' || ( mode === 'signup' ? signup === record.redirectTo : ! signup ) )
		) {
			return record;
		}
	} catch {
		// Reject missing or malformed handoffs.
	}
	if ( mode === 'login' ) {
		clearChatGPTConnectorRedirect();
	}
	return null;
}

function readConnectorAttempt( record: ConnectorRecord ) {
	const original = readMcpOAuthAttempt( record.attempt, record.savedAt );
	const attempt = readMcpOAuthAttempt( original );
	return attempt?.integration === 'chatgpt' ? attempt : null;
}

/** Peek without spending or clearing a login handoff, even if its metadata is unusable. */
export function getChatGPTConnectorContext(
	service: string,
	redirectTo?: string,
	mode: 'peek' | 'signup' = 'peek'
) {
	const record = readConnectorRecord( mode );
	// Signup stores the destination separately and does not rebind the login service.
	// A previously bound service must still agree with the callback.
	if (
		! record ||
		( record.service ?? ( mode === 'signup' ? service : 'chatgpt' ) ) !== service ||
		( redirectTo !== undefined && record.redirectTo !== redirectTo )
	) {
		return null;
	}
	return { redirectTo: record.redirectTo, attempt: readConnectorAttempt( record ) };
}

/**
 * The attempt saved for a destination that the page's own URL names. An abandoned provider or signup
 * click can leave its choice in storage, but the request is still the same one.
 */
export function getChatGPTDestinationAttempt( redirectTo: string ) {
	const record = readConnectorRecord( 'destination' );
	return record?.redirectTo === redirectTo ? readConnectorAttempt( record ) : null;
}

export function getConnectorEntryAttempt(
	request: ConnectorRequest,
	captured: ConnectorRequest | null
) {
	// The login setup clears the previous record. A reload of this exact request
	// can reuse its original window even after the fragment has been removed.
	if ( captured && ( captured.resume !== request.resume || ! captured.attempt ) ) {
		return;
	}
	const record = readConnectorRecord( 'peek' );
	if ( record?.redirectTo !== request.redirectTo || ! record.attempt ) {
		return captured?.attempt;
	}
	const previous = readConnectorAttempt( record );
	if (
		! previous ||
		( captured?.attempt && previous.attempt_id !== captured.attempt.attempt_id )
	) {
		return;
	}
	return captured?.attempt && captured.attempt.expires < previous.expires
		? captured.attempt
		: previous;
}

function writeConnectorRecord( { attempt, ...record }: ConnectorRecord ) {
	if ( attempt ) {
		try {
			window.sessionStorage.setItem( KEY, JSON.stringify( { ...record, attempt } ) );
			return;
		} catch {
			// The original handoff may still fit when storage is almost full.
		}
	}
	window.sessionStorage.setItem( KEY, JSON.stringify( record ) );
}

/** The live connector request, if `service` is the login that has to return to it. */
export function getChatGPTConnectorRedirect( service = 'chatgpt' ): string | null {
	const record = readConnectorRecord();
	return record && ( record.service ?? 'chatgpt' ) === service ? record.redirectTo : null;
}

/**
 * Hands the live connector request to the login chosen on its own login page. Only that service's
 * callback can read it, and the original expiry still applies.
 */
export function bindChatGPTConnectorRedirect( service: string, redirectTo: unknown ): boolean {
	const record = readConnectorRecord();
	if ( ! record || record.redirectTo !== redirectTo ) {
		return false;
	}
	try {
		writeConnectorRecord( { ...record, service } );
		return true;
	} catch {
		return false;
	}
}

export function saveChatGPTConnectorRedirect( request: ConnectorRequest ) {
	writeConnectorRecord( {
		redirectTo: request.redirectTo,
		savedAt: Date.now(),
		attempt: request.attempt,
	} );
}

export function withChatGPTConnector( startUrl: string, redirectTo: string | null ) {
	if ( ! redirectTo || ! isConnectorRedirect( redirectTo ) ) {
		return startUrl;
	}
	const url = new URL( startUrl );
	url.searchParams.set( 'chatgpt_resume', redirectTo.slice( AUTHORIZE.length ) );
	return url.href;
}
