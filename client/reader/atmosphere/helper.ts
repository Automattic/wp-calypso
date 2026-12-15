export const ATMOSPHERE_PREFIX = 'reader/atmosphere';
export const TIMELINE_TAB = 'timeline';
export const NOTIFICATIONS_TAB = 'notifications';
export const PROFILE_TAB = 'profile';
export const DEFAULT_ATMOSPHERE_TAB = TIMELINE_TAB;

/**
 * Name of the network an ATmosphere connection is shown as. Accounts hosted
 * by Bluesky report a PDS under `bsky.network` (or the legacy `bsky.social`);
 * an unknown PDS counts as Bluesky too, since that is what almost everyone
 * connects.
 */
export function getAtmosphereNetworkLabel( pdsHostname?: string | null ): string {
	const host = pdsHostname?.trim().toLowerCase();
	if ( ! host || host === 'bsky.social' || host.endsWith( '.bsky.network' ) ) {
		return 'Bluesky';
	}
	return 'ATmosphere';
}
