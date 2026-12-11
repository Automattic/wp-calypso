import config from '@automattic/calypso-config';

/** A development-only prototype. See `config/dashboard-development.json`. */
export function isFrustrationPrototypeEnabled() {
	return config.isEnabled( 'dashboard/frustration-led-prototype' );
}

/**
 * The plan-upgrade flow. The dashboard-only dev server does not serve the main Calypso app, so
 * `wpcomLink()` would point at `calypso.localhost`, which answers "Page not found". While the
 * prototype is on in development, the link goes to live wordpress.com instead. Opening the link buys
 * nothing. Everywhere else the caller's own link is used.
 */
export function planUpgradeLink( fallback: string ) {
	if ( isFrustrationPrototypeEnabled() && config( 'env' ) === 'development' ) {
		return 'https://wordpress.com/setup/plan-upgrade/';
	}
	return fallback;
}
