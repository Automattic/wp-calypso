// The `@id`s match the WordPress.com structured data MU plugin's.

const WPCOM_URL = 'https://wordpress.com/';
const PLUGINS_URL = 'https://wordpress.com/plugins';
const ORGANIZATION_ID = `${ WPCOM_URL }#organization`;
const WEBSITE_ID = `${ WPCOM_URL }#website`;
const LOGO_ID = `${ WPCOM_URL }#logo`;
const AUTOMATTIC_URL = 'https://automattic.com/';

const getOrganization = () => ( {
	'@type': 'Organization',
	'@id': ORGANIZATION_ID,
	url: WPCOM_URL,
	name: 'WordPress.com',
	foundingDate: '2005-08-01',
	logo: {
		'@type': 'ImageObject',
		'@id': LOGO_ID,
		url: 'https://s1.wp.com/home.logged-out/images/wpcom-logo.png',
		width: 512,
		height: 512,
		caption: 'WordPress.com',
	},
	image: { '@id': LOGO_ID },
	sameAs: [
		'https://x.com/wordpressdotcom',
		'https://www.facebook.com/WordPresscom',
		'https://www.instagram.com/wordpressdotcom/',
		'https://www.linkedin.com/company/wordpress',
		'https://www.youtube.com/WordPressdotcom',
		'https://www.pinterest.com/wordpressdotcom/',
		'https://en.wikipedia.org/wiki/WordPress.com',
	],
	parentOrganization: {
		'@type': 'Corporation',
		'@id': `${ AUTOMATTIC_URL }#organization`,
		name: 'Automattic',
		url: AUTOMATTIC_URL,
	},
} );

const getWebSite = () => ( {
	'@type': 'WebSite',
	'@id': WEBSITE_ID,
	url: WPCOM_URL,
	name: 'WordPress.com',
	publisher: { '@id': ORGANIZATION_ID },
} );

/**
 * @param {Object} options
 * @param {string} options.url Canonical URL
 * @param {string} options.name Page title, without the site name
 * @param {string} [options.description] Meta description
 * @param {string} options.language Locale slug
 * @param {'CollectionPage'|'WebPage'} options.pageType
 * @param {Array<{name: string, url: string}>} options.breadcrumbs
 * @param {{url: string, width?: number, height?: number}} [options.image]
 * @returns {Object} JSON-LD document
 */
export function buildPluginsStructuredData( {
	url,
	name,
	description,
	language,
	pageType,
	breadcrumbs,
	image,
} ) {
	const breadcrumbId = `${ url }#breadcrumbs`;
	const primaryImage = image && {
		'@type': 'ImageObject',
		'@id': `${ url }#primaryimage`,
		url: image.url,
		...( image.width && image.height && { width: image.width, height: image.height } ),
		caption: name,
	};

	const webPage = {
		'@type': pageType,
		'@id': `${ url }#webpage`,
		url,
		name,
		...( description && { description } ),
		inLanguage: language,
		isPartOf: { '@id': WEBSITE_ID },
		publisher: { '@id': ORGANIZATION_ID },
		breadcrumb: { '@id': breadcrumbId },
		...( primaryImage && { primaryImageOfPage: { '@id': primaryImage[ '@id' ] } } ),
	};

	const breadcrumbList = {
		'@type': 'BreadcrumbList',
		'@id': breadcrumbId,
		itemListElement: breadcrumbs.map( ( crumb, index ) => ( {
			'@type': 'ListItem',
			position: index + 1,
			name: crumb.name,
			item: crumb.url,
		} ) ),
	};

	return {
		'@context': 'https://schema.org',
		'@graph': [
			getOrganization(),
			getWebSite(),
			breadcrumbList,
			...( primaryImage ? [ primaryImage ] : [] ),
			webPage,
		],
	};
}

/**
 * Skips the generated pattern WordPress.org shows for plugins without an icon.
 * @param {string} [icon] Normalized plugin `icon`
 * @returns {{url: string, width?: number, height?: number} | undefined}
 */
export function getPluginIconImage( icon ) {
	if (
		typeof icon !== 'string' ||
		! /^https?:\/\//.test( icon ) ||
		icon.includes( 'geopattern' )
	) {
		return undefined;
	}

	// e.g. `icon-256x256.png`.
	const size = /-(\d+)x(\d+)\.\w+(?:\?|$)/.exec( icon );
	return size
		? { url: icon, width: Number( size[ 1 ] ), height: Number( size[ 2 ] ) }
		: { url: icon };
}

export const getPluginsHomeBreadcrumbs = ( translate ) => [
	{ name: translate( 'Home' ), url: WPCOM_URL },
	{ name: translate( 'Plugins' ), url: PLUGINS_URL },
];

export const getPluginsBrowserDescription = ( translate ) =>
	translate(
		'Browse 50,000+ free and premium WordPress plugins — SEO, ecommerce, booking, security, and more. Available on Personal plans and up.'
	);
