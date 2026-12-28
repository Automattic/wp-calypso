import config from '@automattic/calypso-config';
import { getUrlParts, isAllowedRedirectUrl, isSameOrigin } from '@automattic/calypso-url';
import {
	getChatGPTConnectorRedirect,
	clearChatGPTConnectorRedirect,
	isConnectorRedirect,
} from 'calypso/login/chatgpt-connector/storage';
import { getClaudeConnectorFallbackRedirect } from './claude-connector';

/**
 * The ChatGPT callback route carries no `redirect_to`, and the stored `login_redirect_to` is spent
 * when the callback is handled. An existing account (ownership proof, second factor, explicit
 * Connect) or a new one (signup Continue) still has to reach the destination the person started
 * from, so it is kept here for as long as the grant can be used.
 */
export const SOCIAL_LINK_REDIRECT_KEY = 'login_social_link_redirect_to';

const SOCIAL_LINK_REDIRECT_TTL_MS = 14 * 60 * 1000;

type SocialLinkRedirect = {
	service: string;
	redirectTo: string;
	savedAt: number;
};

function getStorage(): Storage | null {
	try {
		return typeof window !== 'undefined' ? window.sessionStorage : null;
	} catch {
		return null;
	}
}

const SAFE_REDIRECT_HOSTS = [ 'wordpress.com', 'public-api.wordpress.com' ];

/** A same-origin path, or an https URL on WordPress.com. */
export function isSafeSocialLinkRedirect( url: unknown ): url is string {
	if ( typeof url !== 'string' || ! url ) {
		return false;
	}

	if ( url.startsWith( '/' ) && ! url.startsWith( '//' ) ) {
		// Resolving also rejects `/\host`, which browsers read as protocol-relative.
		return isSameOrigin( url );
	}

	return (
		getUrlParts( url ).protocol === 'https:' && isAllowedRedirectUrl( url, SAFE_REDIRECT_HOSTS )
	);
}

function isStoredService( service: unknown ): service is 'chatgpt' {
	return service === 'chatgpt' && config.isEnabled( 'sign-in-with-chatgpt' );
}

export function saveSocialLinkRedirect( service: unknown, redirectTo: unknown ): void {
	if (
		! isStoredService( service ) ||
		typeof redirectTo !== 'string' ||
		! redirectTo ||
		isConnectorRedirect( redirectTo )
	) {
		return;
	}

	const record: SocialLinkRedirect = { service, redirectTo, savedAt: Date.now() };
	try {
		getStorage()?.setItem( SOCIAL_LINK_REDIRECT_KEY, JSON.stringify( record ) );
	} catch {}
}

export function clearSocialLinkRedirect(): void {
	clearChatGPTConnectorRedirect();
	try {
		getStorage()?.removeItem( SOCIAL_LINK_REDIRECT_KEY );
	} catch {}
}

function readSocialLinkRedirect(
	service: unknown,
	now: number,
	clearInvalid: boolean
): string | null {
	if ( ! isStoredService( service ) ) {
		// A destination left by a session with the flag on is dropped once the flag is off.
		if ( clearInvalid && service === 'chatgpt' ) {
			clearSocialLinkRedirect();
		}
		return null;
	}

	let record: Partial< SocialLinkRedirect > | null;
	try {
		record = JSON.parse( getStorage()?.getItem( SOCIAL_LINK_REDIRECT_KEY ) ?? 'null' );
	} catch {
		record = null;
	}

	const age = now - Number( record?.savedAt );
	if (
		! record ||
		record.service !== service ||
		! isSafeSocialLinkRedirect( record.redirectTo ) ||
		isConnectorRedirect( record.redirectTo ) ||
		! ( age >= 0 && age < SOCIAL_LINK_REDIRECT_TTL_MS )
	) {
		if ( clearInvalid && record ) {
			clearSocialLinkRedirect();
		}
		return null;
	}

	return record.redirectTo;
}

export function getSocialLinkRedirect( service: unknown, now = Date.now() ): string | null {
	return readSocialLinkRedirect( service, now, true );
}

export function peekSocialLinkRedirect( service: unknown ): string | null {
	return readSocialLinkRedirect( service, Date.now(), false );
}

/**
 * The destination of a pending social link: the current one, else the stored Claude connector
 * request, then a live ChatGPT connector request before the generic link destination.
 */
export function getSocialLinkFallbackRedirect< T >(
	redirectTo: T,
	service: string | null | undefined
): T | string {
	if ( service === 'chatgpt' && ! config.isEnabled( 'sign-in-with-chatgpt' ) ) {
		clearSocialLinkRedirect();
		return redirectTo;
	}
	const fallback = getClaudeConnectorFallbackRedirect( redirectTo, service );
	if ( fallback ) {
		return fallback;
	}

	const connector = service === 'chatgpt' && getChatGPTConnectorRedirect();
	return connector || getSocialLinkRedirect( service ) || fallback;
}

/**
 * Keeps the destination for a login that leaves the page (a social provider's redirect) and comes
 * back through its callback.
 */
export function rememberLoginRedirect( redirectTo: unknown ): void {
	if ( typeof redirectTo !== 'string' || ! redirectTo || isConnectorRedirect( redirectTo ) ) {
		return;
	}

	try {
		getStorage()?.setItem( 'login_redirect_to', redirectTo );
	} catch {}
}
