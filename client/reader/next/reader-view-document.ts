import { safeLink } from 'calypso/lib/post-normalizer/utils';
import type { Post } from 'calypso/reader/data/post/cache';

const STYLES = `
	:root { color-scheme: light dark; }
	body { font: 18px/1.7 Georgia, serif; max-width: 680px; margin: 0 auto; padding: 48px 24px; overflow-wrap: break-word; }
	h1 { font-size: 2em; line-height: 1.2; }
	img, video, iframe { max-width: 100%; height: auto; }
	pre { overflow-x: auto; }
	.notice { font-family: system-ui, sans-serif; font-size: 16px; margin: 32px 0; }
	.notice a { display: inline-block; margin-top: 8px; padding: 8px 20px; border-radius: 4px; background: LinkText; color: Canvas; font-weight: 600; text-decoration: none; }
`;

/**
 * The address of the post on its own site, or `null` if it isn't a web address.
 * Feeds often list `http:` links for sites that moved to `https:`, and browsers
 * block `http:` frames in `https:` pages.
 */
export function getPostPageUrl( post: Post ): string | null {
	if ( ! post.URL || ! /^https?:\/\//i.test( post.URL ) ) {
		return null;
	}
	return post.URL.replace( /^http:/i, 'https:' );
}

/**
 * Hides the admin bar on WordPress.com and Jetpack sites, which would otherwise show
 * below ours. Not `preview=true`, which shows authors their unpublished changes.
 * WordPress.com doesn't count views of pages loaded with `theme_preview`.
 */
const FRAME_QUERY = 'iframe=true&theme_preview=true';

/**
 * The address to load in a frame, or `null` if the post can't load in one: private
 * posts need a login that frames on another domain don't get.
 */
export function getOriginalUrl( post: Post ): string | null {
	const pageUrl = getPostPageUrl( post );
	if ( post.site_is_private || ! pageUrl || ! URL.canParse( pageUrl ) ) {
		return null;
	}
	const url = new URL( pageUrl );
	url.search += `${ url.search ? '&' : '?' }${ FRAME_QUERY }`;
	return url.href;
}

/**
 * A standalone HTML document with the post's content. Render it only in a
 * sandboxed iframe without `allow-scripts`: the content comes from any feed.
 * `notice` explains why the original page isn't shown, with a link to open it.
 */
export function getReaderViewDocument(
	post: Post,
	notice?: { text: string; linkText: string }
): string {
	const doc = document.implementation.createHTMLDocument( '' );

	const base = doc.createElement( 'base' );
	base.target = '_blank';
	const href = post.URL && safeLink( post.URL );
	if ( href ) {
		base.href = href;
	}
	const style = doc.createElement( 'style' );
	style.textContent = STYLES;
	doc.head.append( base, style );

	const title = doc.createElement( 'h1' );
	title.textContent = post.title ?? '';
	const byline = doc.createElement( 'p' );
	byline.textContent = [ post.author?.name, post.site_name ].filter( Boolean ).join( ' · ' );
	const content = doc.createElement( 'article' );
	content.innerHTML = String( post.content ?? '' );
	doc.body.append( title, byline );
	if ( notice && href ) {
		const noticeElement = doc.createElement( 'div' );
		noticeElement.className = 'notice';
		const link = doc.createElement( 'a' );
		link.href = href;
		link.rel = 'noopener noreferrer';
		link.textContent = notice.linkText;
		noticeElement.append( notice.text, doc.createElement( 'br' ), link );
		doc.body.append( noticeElement );
	}
	doc.body.append( content );

	return `<!DOCTYPE html>${ doc.documentElement.outerHTML }`;
}
