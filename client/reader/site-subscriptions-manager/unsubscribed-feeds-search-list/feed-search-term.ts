/**
 * A shared watch opens a JavaScript dashboard. Resolve its public RSS URL
 * before Reader searches, so sharing the same watch from different clients
 * gives one feed identity. Never carry query parameters into a subscription.
 */
export function feedSearchTerm( term: string ): string {
	if ( ! term.startsWith( 'https://tools.tensorust.com/' ) ) {
		return term;
	}

	let url: URL;
	try {
		url = new URL( term );
	} catch {
		return term;
	}

	if (
		url.origin !== 'https://tools.tensorust.com' ||
		! [ '/research-watches', '/watch-card' ].includes( url.pathname ) ||
		url.hash ||
		url.searchParams.getAll( 'id' ).length !== 1 ||
		Array.from( url.searchParams.keys() ).some( ( key ) => key !== 'id' && key !== 'channel' )
	) {
		return term;
	}

	const id = url.searchParams.get( 'id' );
	if ( ! id || ! /^(?:w-[a-f0-9]{32}|us-software-jobs|nasa-posts)$/.test( id ) ) {
		return term;
	}

	return `https://tools.tensorust.com/watches/${ id }?format=rss`;
}
