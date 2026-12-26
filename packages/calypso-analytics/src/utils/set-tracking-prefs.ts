import { optionalConfig } from '@automattic/calypso-config';
import cookie from 'cookie';
import { default as getTrackingPrefs, TRACKING_PREFS_COOKIE_V2 } from './get-tracking-prefs';
import type { TrackingPrefs } from './get-tracking-prefs';

type TrackingPrefsData = Partial<
	Omit< TrackingPrefs, 'buckets' > & { buckets: Partial< TrackingPrefs[ 'buckets' ] > }
>;

const COOKIE_MAX_AGE = 60 * 60 * 24 * ( 365.25 / 2 ); /* six months; 365.25 -> avg days in year */

/**
 * Returns the root domain of the configured `hostname` (e.g. `wordpress.com` for
 * `my.wordpress.com`), so the consent cookie is shared with the other subdomains, like
 * wp-admin on `*.wordpress.com`. Taking the last two labels is enough because no configured
 * hostname sits under a multi-label public suffix such as `co.uk`.
 *
 * Returns `undefined`, which keeps the cookie on the current host, when there is no configured
 * hostname or the page is served from a host outside it (e.g. Calypso Live), as the browser
 * would reject a cookie for a domain the page isn't on.
 */
export const getTrackingPrefsCookieDomain = (): string | undefined => {
	const hostname = optionalConfig< string | false >( 'hostname' );
	if ( typeof hostname !== 'string' || typeof window === 'undefined' ) {
		return undefined;
	}

	const domain = hostname.split( '.' ).slice( -2 ).join( '.' );
	const currentHostname = window.location.hostname;
	if ( currentHostname !== domain && ! currentHostname.endsWith( `.${ domain }` ) ) {
		return undefined;
	}

	return domain;
};

const setTrackingPrefs = ( newPrefs: TrackingPrefsData ): TrackingPrefs => {
	const { ok, buckets } = getTrackingPrefs();

	const newOptions = {
		ok: typeof newPrefs.ok === 'boolean' ? newPrefs.ok : ok,
		buckets: {
			...buckets,
			...newPrefs.buckets,
		},
	};

	const domain = getTrackingPrefsCookieDomain();

	if ( domain ) {
		// Remove the host-only cookie earlier versions set, or it would shadow the new one.
		document.cookie = cookie.serialize( TRACKING_PREFS_COOKIE_V2, '', {
			path: '/',
			maxAge: 0,
		} );
	}

	document.cookie = cookie.serialize( TRACKING_PREFS_COOKIE_V2, JSON.stringify( newOptions ), {
		path: '/',
		maxAge: COOKIE_MAX_AGE,
		domain,
	} );

	return newOptions;
};

export default setTrackingPrefs;
