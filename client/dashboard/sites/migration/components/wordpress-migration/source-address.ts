/**
 * The address of the site being migrated as people know it: without a scheme or leading www, and with its path.
 */
export function getSourceAddress( sourceUrl?: string | null ) {
	try {
		const { hostname, pathname } = new URL( sourceUrl ?? '' );
		return hostname.replace( /^www\./, '' ) + ( pathname === '/' ? '' : pathname );
	} catch {
		return '';
	}
}
