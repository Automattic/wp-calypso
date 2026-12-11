import {
	EMBED_FRAME_ARG,
	EMBED_WINDOW_ARG,
	type HelpCenterEmbedMode,
} from '@automattic/help-center/src/embed/protocol';

/**
 * How the page is shown, from its parsed query: in a frame, in its own window, or not at all.
 */
export function getEmbedModeFromQuery(
	query: Record< string, unknown > = {}
): HelpCenterEmbedMode | undefined {
	if ( EMBED_FRAME_ARG in query ) {
		return 'iframe';
	}

	return EMBED_WINDOW_ARG in query ? 'popup' : undefined;
}

/**
 * Returns the link if it is a WordPress.com support doc, which is all a site or a URL can open.
 */
export function getSupportDocLink( link?: string ): string | undefined {
	if ( ! link ) {
		return undefined;
	}

	try {
		const { protocol, hostname, pathname, href } = new URL( link );
		const isSupportDoc =
			protocol === 'https:' &&
			( hostname.endsWith( '.support.wordpress.com' ) ||
				( hostname === 'wordpress.com' && /^\/([a-z-]+\/)?support\//.test( pathname ) ) );

		return isSupportDoc ? href : undefined;
	} catch {
		return undefined;
	}
}
