import config from '@automattic/calypso-config';

/**
 * Services whose `user_exists` linking gets the focused "confirm it's you" screen, keyed to the
 * feature flag that gates each one. Other services keep the generic login form with a notice.
 */
const FOCUSED_LINKING_SERVICE_FLAGS: Record< string, string > = {
	claude: 'sign-in-with-claude',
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
