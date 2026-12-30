/** The longest title the preview frame accepts. */
const MAX_TITLE_LENGTH = 100;

/** A readable title for a page that no plan names: `/our-story/` is "Our story". */
export function humanizeRoute( route: string ): string {
	const slug = route.split( '/' ).filter( Boolean ).pop() ?? '';
	let words = slug;
	try {
		words = decodeURIComponent( slug );
	} catch {
		// Not an encoded address, so it is shown as it is.
	}
	words = words.replace( /[-_]+/g, ' ' ).trim();
	return words
		? ( words.charAt( 0 ).toUpperCase() + words.slice( 1 ) ).slice( 0, MAX_TITLE_LENGTH )
		: route;
}

/** A starter publishes its real pages from the start, so only templates are left out. */
export function isStarterPageRoute( route: string ): boolean {
	return route !== '/' && ! route.startsWith( '/_' );
}
