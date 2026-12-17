const STORAGE_KEY = 'wpcom_launch_big_sky_handoff_site';

/**
 * The launch-big-sky step rebuilds the site named in its URL as soon as it loads. The setup
 * chooser records here which site the user picked the builder for, so a link somebody sent,
 * which can name any site the user owns, does not start a build on its own.
 */
export function markLaunchBigSkyHandoff( siteSlug: string ): void {
	try {
		window.sessionStorage.setItem( STORAGE_KEY, siteSlug );
	} catch {}
}

export function isLaunchBigSkyHandoff( siteSlug: string | null ): boolean {
	try {
		return !! siteSlug && window.sessionStorage.getItem( STORAGE_KEY ) === siteSlug;
	} catch {
		return false;
	}
}

export function clearLaunchBigSkyHandoff(): void {
	try {
		window.sessionStorage.removeItem( STORAGE_KEY );
	} catch {}
}
