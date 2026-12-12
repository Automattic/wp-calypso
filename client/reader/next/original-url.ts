import type { Post } from 'calypso/reader/data/post/cache';

/**
 * Hides the admin bar on WordPress.com and Jetpack sites, which would otherwise show
 * below ours. Not `preview=true`, which shows authors their unpublished changes.
 * WordPress.com doesn't count views of pages loaded with `theme_preview`.
 */
const FRAME_QUERY = 'iframe=true&theme_preview=true';

/**
 * The address to load in a frame, or `null` if the post can't load in one: private
 * posts need a login that frames on another domain don't get, and the sandbox can't
 * keep a page on our own domain away from this one.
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
	if ( url.protocol !== 'https:' || url.host === window.location.host ) {
		return null;
	}
	url.search += `${ url.search ? '&' : '?' }${ FRAME_QUERY }`;
	return url.href;
}
