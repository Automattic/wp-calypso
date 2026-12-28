import type { PostObject } from '../types';

interface WooDoc {
	id: number;
	slug: string;
	link: string;
	title: { rendered: string };
	content: { rendered: string };
}

const API = 'https://woocommerce.com/wp-json/wp/v2/documentation';
const DOC_FIELDS = '_fields=id,slug,link,title,content';

const getPath = ( url: string ) => new URL( url ).pathname.replace( /\/+$/, '' );

async function request< T >( pathAndQuery: string ): Promise< T > {
	const response = await fetch( API + pathAndQuery, { credentials: 'omit' } );

	if ( ! response.ok ) {
		throw Object.assign( new Error( 'Could not load the doc.' ), {
			code: 'woo_doc_request_failed',
			status: response.status,
		} );
	}

	return response.json();
}

/**
 * Loads a WooCommerce.com doc from the site's public REST API. The WordPress.com endpoint behind the
 * article view returns no content for these docs (WOOPUBR-2241).
 */
export async function fetchWooDoc( url: string ): Promise< PostObject > {
	const path = getPath( url );
	const isAtPath = ( { link }: Pick< WooDoc, 'link' > ) => getPath( link ) === path;
	const slug = encodeURIComponent( path.split( '/' ).pop() ?? '' );

	// Docs of different extensions can share a slug, such as `settings`, so match the whole path. Most
	// slugs have one doc, so ask for one. The others are listed without their content, which is several
	// megabytes for the docs named `faq`, and there can be more than the ten the API returns by default.
	const [ first ] = await request< WooDoc[] >( `?slug=${ slug }&per_page=1&${ DOC_FIELDS }` );
	let doc = first && isAtPath( first ) ? first : undefined;

	if ( first && ! doc ) {
		const docs = await request< Pick< WooDoc, 'id' | 'link' >[] >(
			`?slug=${ slug }&per_page=100&_fields=id,link`
		);
		const match = docs.find( isAtPath );
		doc = match && ( await request< WooDoc >( `/${ match.id }?${ DOC_FIELDS }` ) );
	}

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
