import type { Site } from './types';

function toHttpUrl( value: string ): string {
	try {
		const url = new URL( value );
		return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : '';
	} catch {
		return '';
	}
}

/**
 * Keeps `admin_url` only as an absolute http(s) URL, in its parsed form, and empties it otherwise.
 * A Jetpack site reports its own `admin_url`, and callers build links and redirects from it, so a
 * value such as `https:/path` would otherwise resolve against our own host.
 * @param site The site as the API returned it.
 */
export function withSafeAdminUrl< T extends Pick< Site, 'options' > >( site: T ): T {
	const adminUrl = site.options?.admin_url;
	if ( ! adminUrl ) {
		return site;
	}
	const safeAdminUrl = toHttpUrl( adminUrl );
	if ( safeAdminUrl === adminUrl ) {
		return site;
	}
	return { ...site, options: { ...site.options, admin_url: safeAdminUrl } };
}
