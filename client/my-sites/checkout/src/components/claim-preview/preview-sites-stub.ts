/**
 * PROTOTYPE: stands in for an endpoint that tells a visitor with the claim
 * cookie about the preview named in `claim_preview`. These are public theme
 * demos. Any blog ID that isn't listed shows the first one.
 */
export interface PreviewSite {
	title: string;
	address: string;
	/** Where the visitor sees the preview, and where leaving checkout goes back to. */
	previewUrl: string;
	screenshotUrl: string;
}

const themeDemo = ( title: string, theme: string ): PreviewSite => ( {
	title,
	address: `${ theme }demo.wordpress.com`,
	previewUrl: `https://${ theme }demo.wordpress.com/`,
	screenshotUrl: `https://i0.wp.com/s2.wp.com/wp-content/themes/pub/${ theme }/screenshot.png?ssl=1`,
} );

const PREVIEW_SITES: Record< number, PreviewSite > = {
	1: themeDemo( 'Jean-Luc Pâtisserie', 'patisserie' ),
	2: themeDemo( 'Harbor & Sons', 'pipeline' ),
	3: themeDemo( 'Yoga with Jenn', 'jenn' ),
};

export function getPreviewSite( blogId: number | undefined ): PreviewSite | undefined {
	return blogId ? ( PREVIEW_SITES[ blogId ] ?? PREVIEW_SITES[ 1 ] ) : undefined;
}
