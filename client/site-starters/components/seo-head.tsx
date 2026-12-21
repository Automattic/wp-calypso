import DocumentHead from 'calypso/components/data/document-head';
import { getResizedImageUrl } from 'calypso/site-starters/lib/get-resized-image-url';
import type { SiteStarterImage } from '@automattic/api-core';

const OG_IMAGE_WIDTH = 1200;

type SeoHeadProps = {
	title: string;
	description: string;
	image?: SiteStarterImage | null;
};

/**
 * The title, meta description and Open Graph tags. The server adds the localized canonical and
 * hreflang links.
 */
export function SeoHead( { title, description, image }: SeoHeadProps ) {
	const imageUrl = image ? getResizedImageUrl( image.url, OG_IMAGE_WIDTH ) : null;

	const meta = [
		{ name: 'description', content: description },
		{ property: 'og:title', content: title },
		{ property: 'og:description', content: description },
		...( imageUrl ? [ { property: 'og:image', content: imageUrl } ] : [] ),
		...( imageUrl && image?.alt ? [ { property: 'og:image:alt', content: image.alt } ] : [] ),
	];

	return <DocumentHead title={ title } meta={ meta } />;
}
