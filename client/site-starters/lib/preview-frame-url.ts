/**
 * The preview site's address, as the other site previews in Calypso load it: without the
 * admin bar, the free site banners, the cookie notice or the preview site's "Start with this
 * design" badge (`hide_claim`), and keeping that as it is browsed. Nothing for an address that
 * isn't a full `https:` URL, so the page shows the screenshots instead.
 */
export function getPreviewFrameUrl( previewUrl: string ): string | undefined {
	if ( ! URL.canParse( previewUrl ) ) {
		return undefined;
	}

	const parsed = new URL( previewUrl );
	if ( parsed.protocol !== 'https:' ) {
		return undefined;
	}

	parsed.searchParams.set( 'iframe', 'true' );
	parsed.searchParams.set( 'preview', 'true' );
	parsed.searchParams.set( 'hide_banners', 'true' );
	parsed.searchParams.set( 'theme_preview', 'true' );
	parsed.searchParams.set( 'hide_claim', 'true' );

	return parsed.toString();
}
