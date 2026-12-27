import type { PostObject } from '../types';

interface WooDoc {
	id: number;
	slug: string;
	link: string;
	title: { rendered: string };
	content: { rendered: string };
}

const getPath = ( url: string ) => new URL( url ).pathname.replace( /\/+$/, '' );

/**
 * Loads a WooCommerce.com doc from the site's public REST API. The WordPress.com endpoint behind the
 * article view returns no content for these docs (WOOPUBR-2241).
 */
export async function fetchWooDoc( url: string ): Promise< PostObject > {
	const path = getPath( url );
	const slug = path.split( '/' ).pop() ?? '';
	const response = await fetch(
		`https://woocommerce.com/wp-json/wp/v2/documentation?slug=${ slug }&_fields=id,slug,link,title,content`,
		{ credentials: 'omit' }
	);

	if ( ! response.ok ) {
		throw Object.assign( new Error( 'Could not load the doc.' ), {
			code: 'woo_doc_request_failed',
			status: response.status,
		} );
	}

	const docs: WooDoc[] = await response.json();
	// Docs of different extensions can share a slug, such as `settings`, so match the whole path.
	const doc = docs.find( ( { link } ) => getPath( link ) === path );

	if ( ! doc ) {
		throw Object.assign( new Error( 'Doc not found.' ), {
			code: 'woo_doc_not_found',
			status: 404,
		} );
	}

	return {
		ID: doc.id,
		URL: doc.link,
		slug: doc.slug,
		title: doc.title.rendered,
		content: doc.content.rendered,
	};
}
