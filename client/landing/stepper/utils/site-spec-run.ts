/**
 * Which sites this tab has sent to the site-spec step.
 *
 * The step starts work on a site as soon as it loads (an Atomic transfer, a blueprint import, a
 * build), for whichever site its URL names. A URL can come from anywhere, so the step only does
 * that for a site one of Calypso's own flows handed over in this tab, and asks the customer first
 * otherwise.
 */
const SESSION_KEY = 'site-spec-runs';
const MAX_REMEMBERED_SITES = 20;

function readRememberedSites(): string[] {
	try {
		const stored = JSON.parse( window.sessionStorage.getItem( SESSION_KEY ) ?? '[]' );
		return Array.isArray( stored )
			? stored.filter( ( site ): site is string => typeof site === 'string' )
			: [];
	} catch {
		return [];
	}
}

/**
 * Record that a flow is handing a site over to the site-spec step. Both the slug and the ID are
 * kept, because the step's URL may name the site by either.
 */
export function rememberSiteSpecRun( {
	siteSlug,
	siteId,
}: {
	siteSlug?: string | null;
	siteId?: string | number | null;
} ): void {
	const identifiers = [
		...( siteSlug ? [ siteSlug ] : [] ),
		...( siteId && String( siteId ) !== '0' ? [ String( siteId ) ] : [] ),
	];
	if ( ! identifiers.length ) {
		return;
	}

	const sites = [
		...readRememberedSites().filter( ( site ) => ! identifiers.includes( site ) ),
		...identifiers,
	].slice( -MAX_REMEMBERED_SITES );

	try {
		window.sessionStorage.setItem( SESSION_KEY, JSON.stringify( sites ) );
	} catch {
		// sessionStorage unavailable: the step asks the customer before it starts.
	}
}

export function isSiteSpecRunRemembered( siteIdentifier: string ): boolean {
	return readRememberedSites().includes( siteIdentifier );
}
