import config from '@automattic/calypso-config';
import type { PreviewSite } from './use-preview-site';

const themeDemo = ( blogId: number, title: string, theme: string ): PreviewSite => ( {
	blogId,
	title,
	address: `${ theme }demo.wordpress.com`,
	url: `https://${ theme }demo.wordpress.com/`,
	screenshotUrl: `https://i0.wp.com/s2.wp.com/wp-content/themes/pub/${ theme }/screenshot.png?ssl=1`,
} );

const SAMPLES: Record< number, PreviewSite > = {
	1: themeDemo( 1, 'Jean-Luc Pâtisserie', 'patisserie' ),
	2: themeDemo( 2, 'Harbor & Sons', 'pipeline' ),
	3: themeDemo( 3, 'Yoga with Jenn', 'jenn' ),
};

/** Checkout only pretends to pay for a sample, so this must stay off wherever people really buy. */
const SAMPLES_FLAG = 'checkout/claim-preview-samples';

/**
 * For demos: `claim_preview` 1, 2 and 3, which are never previews, show public
 * theme demos, and checkout only pretends to pay.
 */
export function getSamplePreview( blogId: number | undefined ): PreviewSite | undefined {
	return blogId && config.isEnabled( SAMPLES_FLAG ) ? SAMPLES[ blogId ] : undefined;
}
