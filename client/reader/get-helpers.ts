import { getUrlParts } from '@automattic/calypso-url';
import { translate } from 'i18n-calypso';
import { ReactNode } from 'react';
import { decodeEntities, stripHTML } from 'calypso/lib/formatting';
import { areEqualIgnoringWhitespaceAndCase } from 'calypso/lib/string';
import { isAuthorNameBlocked } from 'calypso/reader/lib/author-name-blocklist';
import { formatUrlForDisplay } from 'calypso/reader/lib/feed-display-helper';
import { isSiteDescriptionBlocked } from 'calypso/reader/lib/site-description-blocklist';

export interface ReaderSite {
	description: string;
	domain: string;
	feed_URL: string;
	is_error: boolean;
	name: string;
	title: string;
	owner?: {
		name: string;
		first_name: string;
		last_name: string;
	};
	subscribers_count: number;
	URL?: string;
}

export interface ReaderPost {
	attachments?: { [ key: number ]: { alt: string } };
	author?: {
		avatar_URL: string;
	};
	feed_URL: string;
	is_seen: boolean;
	post_thumbnail?: {
		ID: number;
	};
	site_icon?: { img: string } | string;
	site_name: string;
	site_URL: string;
	title: string;
}

export interface ReaderFeed {
	description: string;
	feed_URL: string;
	is_error: boolean;
	name: string;
	title: string;
	URL?: string;
	subscribers_count: number;
}

interface GetSiteUrlArgs {
	feed?: Partial< ReaderFeed >;
	site?: Partial< ReaderSite >;
	post?: Partial< ReaderPost >;
}

/**
 * Given a feed, site, or post: return the site url. return false if one could not be found.
 */
export const getSiteUrl = ( { feed, site, post }: GetSiteUrlArgs = {} ): string | undefined => {
	const siteUrl = !! site && ( site.URL || site.domain );
	const feedUrl = !! feed && ( feed.URL || feed.feed_URL );
	const postUrl = !! post && post.site_URL;

	if ( ! siteUrl && ! feedUrl && ! postUrl ) {
		return undefined;
	}

	return siteUrl || feedUrl || postUrl || undefined;
};

interface GetFeedUrlArgs {
	feed?: Partial< ReaderFeed >;
	site?: Partial< ReaderSite >;
	post?: Partial< ReaderPost >;
}

/**
 * Given a feed, site, or post: return the feed url. return false if one could not be found.
 * The feed url is different from the site url in that it is unique per feed. A single siteUrl may
 * be home to many feeds
 */
export const getFeedUrl = ( { feed, site, post }: GetFeedUrlArgs = {} ) => {
	const siteUrl = !! site && site.feed_URL;
	const feedUrl = !! feed && ( feed.feed_URL || feed.URL );
	const postUrl = !! post && post.feed_URL;

	return siteUrl || feedUrl || postUrl;
};

/**
 * Given a feed, site, or post: return the site icon. return false if one could not be found.
 */
export function getPostIcon( post: Partial< ReaderPost > ): string | undefined {
	if ( typeof post?.site_icon === 'object' && post?.site_icon?.img ) {
		return post.site_icon.img;
	}

	if ( typeof post?.site_icon === 'string' ) {
		return post.site_icon;
	}

	return post?.author?.avatar_URL;
}

interface GetSiteDomainArgs {
	feed?: Partial< ReaderFeed >;
	site?: Partial< ReaderSite >;
}

/**
 * getSiteDomain function extracts the domain of a website from the provided `site` and `feed` objects.
 * It returns the domain of the site if available, otherwise, it extracts the domain from the site URL.
 * @returns {string} - The domain of the site. If the `site` object has a `domain` property that is a string,
 *                      it returns that. Otherwise, it gets the URL of the site from the `feed` and `site` objects,
 *                      extracts the hostname from the URL, and returns it. If the hostname is an empty string,
 *                      it returns the site URL. If the hostname starts with "www.", it removes the "www." and returns the rest.
 */
export const getSiteDomain = ( { feed, site }: GetSiteDomainArgs = {} ): string | undefined => {
	if ( typeof site?.domain === 'string' ) {
		return site.domain;
	}

	const siteUrl = getSiteUrl( { feed, site } ) ?? '';
	const hostname = getUrlParts( siteUrl ).hostname;
	return formatUrlForDisplay( hostname === '' ? siteUrl : hostname );
};

interface GetSiteNameArgs {
	feed?: Partial< ReaderFeed >;
	post?: Partial< ReaderPost >;
	site?: Partial< ReaderSite >;
}

/**
 * Given a feed, site, or post: output the best title to use for the owning site.
 */
export const getSiteName = ( { feed, site, post }: GetSiteNameArgs = {} ): string | null => {
	let siteName: string | null | undefined;
	const isDefaultSiteTitle =
		( site && site.name === translate( 'Site Title' ) ) ||
		( feed && feed.name === translate( 'Site Title' ) );

	if ( ! isDefaultSiteTitle && site && site.title ) {
		siteName = site.title;
	} else if ( ! isDefaultSiteTitle && feed && ( feed.name || feed.title ) ) {
		siteName = feed.name || feed.title;
	} else if ( ! isDefaultSiteTitle && post && post.site_name ) {
		siteName = post.site_name;
	} else if ( site && site.is_error && feed && feed.is_error && ! post ) {
		siteName = translate( 'Error fetching feed' );
	} else if ( site && site.domain ) {
		siteName = site.domain;
	} else {
		const siteUrl = getSiteUrl( { feed, site, post } );
		siteName = siteUrl ? getUrlParts( siteUrl ).hostname : null;
	}

	if ( ! siteName ) {
		return null;
	}

	return decodeEntities( siteName );
};

interface GetBylineNamesArgs {
	author?: { name?: string; wpcom_login?: string } | null;
	siteName?: string | null;
	siteUrl?: string;
}

/**
 * Decide what a byline shows for an author and their site. When both have the same
 * name, the author keeps it for the profile link and the site shows its domain. An
 * author without a Reader profile is left out, so the name isn't repeated.
 */
export const getBylineNames = ( { author, siteName, siteUrl }: GetBylineNamesArgs ) => {
	if ( ! author?.name ) {
		return { showAuthor: false, siteLabel: siteName };
	}

	const authorName = String( author.name );
	if ( ! areEqualIgnoringWhitespaceAndCase( String( siteName ), authorName ) ) {
		return { showAuthor: true, siteLabel: siteName };
	}

	const domain =
		author.wpcom_login && ! isAuthorNameBlocked( authorName )
			? getSiteDomain( { site: { URL: siteUrl } } )
			: undefined;
	if ( ! domain || domain.toLowerCase() === authorName.trim().toLowerCase() ) {
		return { showAuthor: false, siteLabel: siteName };
	}

	return { showAuthor: true, siteLabel: domain };
};

interface GetSiteDescriptionArgs {
	feed?: Partial< ReaderFeed >;
	site?: Partial< ReaderSite >;
}

export const getSiteDescription = ( { site, feed }: GetSiteDescriptionArgs ): string | null => {
	const description = ( site && site.description ) || ( feed && feed.description ) || '';
	if ( isSiteDescriptionBlocked( description ) ) {
		return null;
	}
	return description ? stripHTML( description ) : description;
};

export const getSiteAuthorName = ( site: ReaderSite ): string => {
	const siteAuthor = site && site.owner;
	const authorFullName =
		siteAuthor &&
		( siteAuthor.name ||
			`${ siteAuthor.first_name || '' } ${ siteAuthor.last_name || '' }`.trim() );

	return decodeEntities( authorFullName || '' );
};

/**
 * Return Featured image alt text.
 */
export const getFeaturedImageAlt = ( post: ReaderPost ): string | ReactNode => {
	// Each post can have multiple images attached. To make sure we are selecting
	// the alt text of the correct image attachment, we get the ID of the post thumbnail first
	// and then use it to get the alt text of the Featured image.
	const postThumbnailId = post?.post_thumbnail?.ID;
	if ( ! postThumbnailId ) {
		return '';
	}

	const featuredImageAlt = post?.attachments?.[ postThumbnailId ]?.alt;
	const postTitle = post.title;

	// If there is no Featured image alt text available, return post title instead.
	// This will make sure that the featured image has at least some relevant alt text.
	if ( ! featuredImageAlt ) {
		// translators: Adds explanation to the Featured image alt text in Reader
		return translate( '%(postTitle)s - featured image', { args: { postTitle } } );
	}

	return featuredImageAlt;
};

/**
 * Get the follower count from a site/feed.
 */
export const getFollowerCount = ( feed: ReaderFeed, site: ReaderSite ): number | null => {
	if ( site && site.subscribers_count ) {
		return site.subscribers_count;
	}

	if ( feed && feed.subscribers_count > 0 ) {
		return feed.subscribers_count;
	}

	return null;
};

interface GetSiteNameForSidebarArgs {
	name?: string;
	URL?: string;
}

const isFreeWpcomSubdomain = ( host = '' ): boolean => /\.wordpress\.com$/i.test( host );

/**
 * Label for a followed site: real title, else an `r/subreddit` handle, else the
 * resolved domain. Untitled WordPress.com sites come back named after their free
 * subdomain, so those fall through to the domain from `URL`.
 */
export function getReaderSidebarSiteName( site: GetSiteNameForSidebarArgs ): string {
	const siteName = site.name ?? '';
	// `name` may be URL-shaped, so normalize before the subdomain check.
	const normalizedName = formatUrlForDisplay( siteName ) || siteName;

	if ( siteName && ! isFreeWpcomSubdomain( normalizedName ) ) {
		return siteName;
	}

	// A title-less subreddit reads best as its `r/name` (or `u/name`) handle, since
	// every subreddit resolves to the same generic `reddit.com` domain. The host is
	// anchored so only genuine `reddit.com` feeds qualify.
	const reddit = site.URL?.match( /^https?:\/\/(?:[^/]+\.)?reddit\.com\/(r|user)\/([^/?#]+)/i );
	if ( reddit ) {
		return `${ reddit[ 1 ].toLowerCase() === 'user' ? 'u' : 'r' }/${ reddit[ 2 ] }`;
	}

	const siteDomain = site.URL ? getSiteDomain( { site: { URL: site.URL } } ) : undefined;
	if ( siteDomain ) {
		return siteDomain;
	}

	return siteName;
}
