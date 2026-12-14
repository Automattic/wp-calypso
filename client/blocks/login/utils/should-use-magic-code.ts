import config from '@automattic/calypso-config';

type ShouldUseMagicCodeProps = {
	/**
	 * Whether the login is for a Jetpack site.
	 */
	isJetpack?: boolean;
	/**
	 * Whether the login is for a WordPress.com MCP OAuth connection.
	 */
	isMcpOAuth?: boolean;
	/**
	 * Whether the login is for a Woo Jetpack Connection.
	 */
	isWooJPC?: boolean;
};

/**
 * Returns true if the login should use magic code.
 * @param {ShouldUseMagicCodeProps} options
 * @returns {boolean}
 */
export function shouldUseMagicCode( {
	isJetpack,
	isMcpOAuth,
	isWooJPC,
}: ShouldUseMagicCodeProps ): boolean {
	if ( isWooJPC ) {
		return false;
	}

	const isMagicCodeEnabled = config.isEnabled( 'login/use-magic-code' );

	if ( ( isJetpack || isMcpOAuth ) && isMagicCodeEnabled ) {
		return true;
	}

	return false;
}
