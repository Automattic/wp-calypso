import type { Post } from 'calypso/reader/data/post/cache';

/**
 * Sites whose feeds share links to other sites. Their posts have little or no content
 * of their own, often just a link to the comments, so Reader view has nothing to show.
 */
const LINK_FEED_HOSTS = [ 'news.ycombinator.com', 'hnrss.org', 'lobste.rs' ];

/**
 * The host of a web address without `www.`, or `null` if it isn't a valid one.
 */
export function getHost( url: unknown ): string | null {
	if ( typeof url !== 'string' || ! URL.canParse( url ) ) {
		return null;
	}
	return new URL( url ).hostname.replace( /^www\./, '' ) || null;
}

/**
 * Whether the post comes from a feed that shares links to other sites.
 */
export function isLinkFeedPost( post: Post ): boolean {
	return [ post.feed_URL, post.site_URL ].some( ( url ) =>
		LINK_FEED_HOSTS.includes( getHost( url ) ?? '' )
	);
}
