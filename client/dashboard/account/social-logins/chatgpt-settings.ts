import config from '@automattic/calypso-config';
import { __ } from '@wordpress/i18n';
import type { SocialLoginConnection } from '@automattic/api-core';

// The disconnect endpoint rejects last_login_method for passwordless users without another enabled login.
export function hasOtherLogin( connections: SocialLoginConnection[] ) {
	return connections.some(
		( { service } ) =>
			// The disconnect endpoint excludes Claude even when its button is visible.
			// Apple is available at login even though Dashboard has no Apple flag.
			[ 'google', 'apple', 'github' ].includes( service ) ||
			( service === 'paypal' && config.isEnabled( 'sign-in-with-paypal' ) )
	);
}

export function getChatGPTDescription( connected: boolean, passwordless?: boolean | null ) {
	if ( ! connected ) {
		return __(
			'Use ChatGPT to log in to WordPress.com. This doesn’t give ChatGPT access to your sites.'
		);
	}
	if ( passwordless === true ) {
		return __(
			'Set a password or add another login before disconnecting ChatGPT. To revoke site access, disconnect WordPress.com in ChatGPT.'
		);
	}
	return __(
		'Disconnecting only removes this login. To revoke site access, disconnect WordPress.com in ChatGPT.'
	);
}
