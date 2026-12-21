import { normalizeNewSiteResponse } from '../utils';

describe( 'normalizeNewSiteResponse', () => {
	it( 'converts the blog ID to a number and keeps the rest of the response', () => {
		expect(
			normalizeNewSiteResponse( {
				success: true,
				blog_details: {
					url: 'https://example.wordpress.com/',
					blogid: '12345',
					blogname: 'Example',
					site_slug: 'example.wordpress.com',
					xmlrpc: 'https://example.wordpress.com/xmlrpc.php',
				},
			} )
		).toEqual( {
			success: true,
			blog_details: {
				url: 'https://example.wordpress.com/',
				blogid: 12345,
				blogname: 'Example',
				site_slug: 'example.wordpress.com',
				xmlrpc: 'https://example.wordpress.com/xmlrpc.php',
			},
		} );
	} );
} );
