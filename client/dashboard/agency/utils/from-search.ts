// A full-screen page's `from` search param: the page its Back link returns to.
export function parseFromSearch( search: Record< string, unknown > ) {
	return typeof search.from === 'string' && search.from.startsWith( '/' ) ? search.from : undefined;
}
