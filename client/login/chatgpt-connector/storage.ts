import config from '@automattic/calypso-config';

const AUTHORIZE = 'https://public-api.wordpress.com/oauth2-1/authorize/?chatgpt_resume=';
const REFERENCE = /^[A-Za-z0-9_-]{43}$/;
const KEY = 'chatgpt_connector_redirect_to';
const TTL = 30 * 60 * 1000;

export type ConnectorRequest = { resume: string; redirectTo: string };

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

type ConnectorRecord = { redirectTo: string; savedAt: number; service?: string };

function readConnectorRecord(): ConnectorRecord | null {
	if ( typeof window === 'undefined' ) {
		return null;
	}
	if ( ! config.isEnabled( 'sign-in-with-chatgpt' ) ) {
		clearChatGPTConnectorRedirect();
		return null;
	}
	try {
		const raw = window.sessionStorage.getItem( KEY );
		if ( ! raw ) {
			return null;
		}
		const record = JSON.parse( raw );
		const age = Date.now() - record?.savedAt;
		if (
			typeof record?.savedAt === 'number' &&
			age >= 0 &&
			age < TTL &&
			isConnectorRedirect( record.redirectTo ) &&
			! window.sessionStorage.getItem( 'signup_redirect_to' )
		) {
			return record;
		}
	} catch {
		// Reject missing or malformed handoffs.
	}
	clearChatGPTConnectorRedirect();
	return null;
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
		window.sessionStorage.setItem( KEY, JSON.stringify( { ...record, service } ) );
		return true;
	} catch {
		return false;
	}
}

export function saveChatGPTConnectorRedirect( request: ConnectorRequest ) {
	window.sessionStorage.setItem(
		KEY,
		JSON.stringify( { redirectTo: request.redirectTo, savedAt: Date.now() } )
	);
}

export function withChatGPTConnector( startUrl: string, redirectTo: string | null ) {
	if ( ! redirectTo || ! isConnectorRedirect( redirectTo ) ) {
		return startUrl;
	}
	const url = new URL( startUrl );
	url.searchParams.set( 'chatgpt_resume', redirectTo.slice( AUTHORIZE.length ) );
	return url.href;
}
