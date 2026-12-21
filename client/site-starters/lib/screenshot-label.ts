import type { SiteStarterImage } from '@automattic/api-core';

/**
 * A short name for a screenshot, like "Tour page", from its alt text. The library writes alts as
 * "<Site>, <kind> starter. <Page>: <what's on it>.", so the name is the part between the
 * starter's name and the colon, without "of <site> on the <theme> theme".
 */
export function getScreenshotLabel( image: Pick< SiteStarterImage, 'alt' > ): string {
	const alt = ( image.alt ?? '' ).trim();
	const afterStarter = alt.match( /\bstarter\.\s+(.+)$/i )?.[ 1 ] ?? alt;
	const name = afterStarter
		.split( /[:.]/ )[ 0 ]
		.replace( /\s+(of|on the)\s+.*$/i, '' )
		.trim();
	return name || alt;
}
