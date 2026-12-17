import type { PreviewSite } from './use-preview-site';

const themeDemo = ( title: string, theme: string ): PreviewSite => ( {
	title,
	address: `${ theme }demo.wordpress.com`,
	previewUrl: `https://${ theme }demo.wordpress.com/`,
	screenshotUrl: `https://i0.wp.com/s2.wp.com/wp-content/themes/pub/${ theme }/screenshot.png?ssl=1`,
} );

const SAMPLES: Record< number, PreviewSite > = {
	1: themeDemo( 'Jean-Luc Pâtisserie', 'patisserie' ),
	2: themeDemo( 'Harbor & Sons', 'pipeline' ),
	3: themeDemo( 'Yoga with Jenn', 'jenn' ),
};

/**
 * For demos outside production: `claim_preview` 1, 2 and 3, which are never
 * previews, show public theme demos, and checkout only pretends to pay.
 */
export function getSamplePreview( blogId: number | undefined ): PreviewSite | undefined {
	return blogId ? SAMPLES[ blogId ] : undefined;
}
