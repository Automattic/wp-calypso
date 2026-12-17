import config from '@automattic/calypso-config';
import { capitalize } from '@automattic/js-utils';

/**
 * Services whose `user_exists` linking gets the focused "confirm it's you" screen, keyed to the
 * feature flag that gates each one. Other services keep the generic login form with a notice.
 */
const FOCUSED_LINKING_SERVICE_FLAGS: Record< string, string > = {
	claude: 'sign-in-with-claude',
	chatgpt: 'sign-in-with-chatgpt',
};

export function isFocusedSocialLinkingService( service: unknown ): service is string {
	if (
		typeof service !== 'string' ||
		! Object.prototype.hasOwnProperty.call( FOCUSED_LINKING_SERVICE_FLAGS, service )
	) {
		return false;
	}

	return config.isEnabled( FOCUSED_LINKING_SERVICE_FLAGS[ service ] );
}

/**
 * Focused services whose connect step needs an explicit click after the ownership proof. A ChatGPT
 * identity is linked only on the account owner's confirmation, never automatically.
 */
const EXPLICIT_CONNECT_SERVICES = [ 'chatgpt' ];

export function isAutoConnectSocialLinkingService( service: unknown ): boolean {
	return (
		isFocusedSocialLinkingService( service ) && ! EXPLICIT_CONNECT_SERVICES.includes( service )
	);
}

const SERVICE_LABELS: Record< string, string > = {
	chatgpt: 'ChatGPT',
};

/** The display name of a social service, e.g. "ChatGPT" rather than "Chatgpt". */
export function getSocialServiceLabel( service: unknown ): string {
	if ( typeof service !== 'string' ) {
		return '';
	}

	return Object.prototype.hasOwnProperty.call( SERVICE_LABELS, service )
		? SERVICE_LABELS[ service ]
		: capitalize( service );
}

/**
 * Errors meaning the server no longer holds the grant or won't link it into this account, so a
 * retry with the same grant can't succeed.
 */
const GRANT_INVALID_ERROR_CODES = [ 'claude_grant_invalid', 'grant_invalid' ];

export function isSocialGrantInvalidError( code: unknown ): boolean {
	return typeof code === 'string' && GRANT_INVALID_ERROR_CODES.includes( code );
}
