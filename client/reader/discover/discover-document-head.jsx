import { useTranslate } from 'i18n-calypso';
import DocumentHead from 'calypso/components/data/document-head';

export const DiscoverDocumentHead = ( { noindex = false } ) => {
	const translate = useTranslate();

	const title = translate( 'Browse popular blogs & read articles ‹ Reader' );
	const description = translate(
		'Explore millions of blogs on WordPress.com. Discover posts, from food and art to travel and photography, and find popular sites that inspire and inform.'
	);

	const meta = [
		{ name: 'description', content: description },
		{ property: 'og:title', content: title },
		{ property: 'og:description', content: description },
		{ property: 'og:image', content: 'https://s1.wp.com/i/featured/hp-2024-jul.jpg' },
		{ name: 'twitter:card', content: 'summary_large_image' },
	];

	if ( noindex ) {
		meta.push( { name: 'robots', content: 'noindex' } );
	}

	const link = [
		{
			rel: 'alternate',
			type: 'application/rss+xml',
			title: translate( 'Discover RSS Feed' ),
			href: 'https://public-api.wordpress.com/rest/v1.2/freshly-pressed/feed',
		},
	];

	return <DocumentHead title={ title } meta={ meta } link={ link } />;
};
