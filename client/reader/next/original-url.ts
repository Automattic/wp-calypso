import type { Post } from 'calypso/reader/data/post/cache';

/**
 * Hides the admin bar on WordPress.com and Jetpack sites, which would otherwise show
 * below ours. Not `preview=true`, which shows authors their unpublished changes.
 * WordPress.com doesn't count views of pages loaded with `theme_preview`.
 */
const FRAME_QUERY = 'iframe=true&theme_preview=true';

/** The domain that sites can share cookies across, such as `wordpress.com`. */
const getSharedDomain = ( hostname: string ) => hostname.split( '.' ).slice( -2 ).join( '.' );

/**
 * Whether the page at `url` could read the cookies our domain shares with its subdomains.
 * `credentialless` frames start without any cookies, but not every browser has them.
 */
const canReadSharedCookies = ( url: URL ) =>
	getSharedDomain( url.hostname ) === getSharedDomain( window.location.hostname ) &&
	! ( 'credentialless' in HTMLIFrameElement.prototype );

/**
 * The address to load in a frame, or `null` if the post can't load in one: private
 * posts need a login that frames on another domain don't get, and the sandbox can't
 * keep a page on our own domain away from this one, or a subdomain's from its cookies.
 */
export function getOriginalUrl( post: Post ): string | null {
	if ( post.site_is_private || ! post.URL || ! URL.canParse( post.URL ) ) {
		return null;
	}
	const url = new URL( post.URL );
	if ( url.protocol === 'http:' ) {
		// Feeds often list `http:` links for sites that moved to `https:`, and browsers
		// block `http:` frames in `https:` pages.
		url.protocol = 'https:';
	}
	if (
		url.protocol !== 'https:' ||
		url.host === window.location.host ||
		canReadSharedCookies( url )
	) {
		return null;
	}
	url.search += `${ url.search ? '&' : '?' }${ FRAME_QUERY }`;
	return url.href;
}

/**
 * What a page may do in its frame. Never `allow-top-navigation`, so it can't take over
 * the tab.
 *
 * `allow-same-origin` lets a page be on its own domain, which many sites break without.
 * With it, a page on our domain could read everything in this one, so a page gets it
 * only once it's known not to redirect there.
 */
export function getSandbox( isOnOtherDomain: boolean ): string {
	const sandbox = 'allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox';
	return isOnOtherDomain ? `${ sandbox } allow-same-origin` : sandbox;
}
