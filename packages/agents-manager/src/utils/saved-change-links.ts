/**
 * What the links of a saved change (`components/saved-changes`) say about the wp-admin page the user
 * has open: whether they lead anywhere else, and whether the change may show here.
 */
import { parseUrl } from './same-url';
import { uriTransformer } from './uri-transformer';

/** Screens that also show what a link leads to, by the link's screen. */
const RELATED_SCREENS: Array< [ link: RegExp, screen: RegExp ] > = [
	[ /\/post\.php$/, /\/edit\.php$/ ],
	[ /\/plugins\.php$/, /\/(plugin-install|update-core)\.php$/ ],
];

/**
 * Whether the URL is the page the user has open. That page's own URL may carry more, such as
 * `settings-updated` after a save, but with a `page` it's a plugin's page.
 */
function isCurrentPage( url: URL ): boolean {
	const current = new URL( window.location.href );

	return (
		url.pathname === current.pathname &&
		url.searchParams.get( 'page' ) === current.searchParams.get( 'page' ) &&
		Array.from( url.searchParams ).every(
			( [ name, value ] ) => current.searchParams.get( name ) === value
		)
	);
}

/**
 * The URL when it's safe to link to and leads to another page, or `undefined`. It can have another
 * origin, as a site's posts do when it has its own domain and its wp-admin doesn't.
 */
export function getOtherPageUrl( url: string ): string | undefined {
	const parsed = parseUrl( uriTransformer( url ) );

	return parsed && ! isCurrentPage( parsed ) ? parsed.href : undefined;
}

/**
 * Whether the open page may show a change, going by the URLs it links to. A change without links
 * could be on any page.
 */
export function mayShowOnCurrentPage( urls: string[] ): boolean {
	return (
		urls.length === 0 ||
		urls.some( ( url ) => {
			const parsed = parseUrl( url );

			return (
				parsed !== null &&
				( isCurrentPage( parsed ) ||
					RELATED_SCREENS.some(
						( [ link, screen ] ) =>
							link.test( parsed.pathname ) && screen.test( window.location.pathname )
					) )
			);
		} )
	);
}
