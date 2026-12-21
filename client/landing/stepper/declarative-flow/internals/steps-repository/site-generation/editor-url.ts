import { addQueryArgs } from '@wordpress/url';
import type { BuildWowGraph } from 'calypso/landing/stepper/utils/build-wow';

function parseStatusUrl( url: unknown ): URL | null {
	if ( typeof url !== 'string' || ! url ) {
		return null;
	}

	try {
		return new URL( url );
	} catch {
		return null;
	}
}

export function getPreviewUrlFromStatus( previewUrl: unknown ): string | null {
	const parsed = parseStatusUrl( previewUrl );
	if ( ! parsed || parsed.protocol !== 'https:' ) {
		return null;
	}

	return parsed.href;
}

/** Where a visitor without an account keeps the site: only ever a WordPress.com checkout. */
export function getClaimUrlFromStatus( claimUrl: unknown ): string | null {
	const parsed = parseStatusUrl( claimUrl );
	if ( ! parsed || parsed.protocol !== 'https:' || parsed.hostname !== 'wordpress.com' ) {
		return null;
	}

	return parsed.href;
}

// The status API computes this URL from the site's admin URL, including custom domains.
export function getEditorUrlFromStatus( liveUrl: unknown, source?: string | null ): string | null {
	const parsed = parseStatusUrl( liveUrl );
	if ( ! parsed ) {
		return null;
	}

	const isLocalHttpDestination =
		parsed.hostname === window.location.hostname &&
		parsed.protocol === 'http:' &&
		window.location.protocol === 'http:';
	if ( parsed.protocol !== 'https:' && ! isLocalHttpDestination ) {
		return null;
	}

	if ( source && ! parsed.searchParams.has( 'source' ) ) {
		parsed.searchParams.set( 'source', source );
	}

	return parsed.href;
}

export function getSiteGenerationUrl( {
	siteId,
	siteSlug,
	specId,
	ref,
	source,
	graph,
	designCandidate,
	preview,
	anonymous,
}: {
	siteId?: number | string | null;
	siteSlug?: string | null;
	specId?: string | null;
	ref?: string | null;
	source?: string | null;
	graph?: BuildWowGraph;
	designCandidate?: string;
	preview?: boolean;
	/** A build for a visitor without an account, on a preview they keep at its claim link. */
	anonymous?: boolean;
} ): string {
	return addQueryArgs( '/setup/ai-site-builder-spec/site-generation', {
		build_wow: '1',
		...( siteId ? { siteId } : {} ),
		...( siteSlug ? { siteSlug } : {} ),
		...( specId ? { specId } : {} ),
		...( ref ? { ref } : {} ),
		...( source ? { source } : {} ),
		...( graph ? { graph } : {} ),
		...( designCandidate ? { designCandidate } : {} ),
		...( preview ? { preview: '1' } : {} ),
		...( anonymous ? { anonymous: '1' } : {} ),
	} );
}
