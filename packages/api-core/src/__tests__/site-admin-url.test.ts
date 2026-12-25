import nock from 'nock';
import { fetchSite } from '../site';
import { fetchPaginatedSites, fetchSites } from '../site-list';

const BASE = 'https://public-api.wordpress.com';
const NOT_HTTP = 'ftp://example.com/wp-admin/';
const SAFE = 'https://example.com/wp-admin/';

const site = ( adminUrl: string ) => ( { ID: 1, options: { admin_url: adminUrl } } );
const sitesOptions = { site_visibility: 'all', include_a8c_owned: false } as const;

describe( 'site admin_url', () => {
	afterEach( () => nock.cleanAll() );

	test.each( [
		[ NOT_HTTP, '' ],
		[ 'https:example.com/wp-admin/', SAFE ],
		[ SAFE, SAFE ],
	] )( 'fetchSite() turns admin_url %s into %j', async ( adminUrl, expected ) => {
		nock( BASE ).get( '/rest/v1.1/sites/1' ).query( true ).reply( 200, site( adminUrl ) );

		const result = await fetchSite( 1 );

		expect( result.options.admin_url ).toBe( expected );
	} );

	test( 'fetchSites() empties a non-http admin_url', async () => {
		nock( BASE )
			.get( '/rest/v1.2/me/sites' )
			.query( true )
			.reply( 200, { sites: [ site( NOT_HTTP ) ] } );

		const [ result ] = await fetchSites( 'all', sitesOptions );

		expect( result.options.admin_url ).toBe( '' );
	} );

	test( 'fetchPaginatedSites() empties a non-http admin_url', async () => {
		nock( BASE )
			.get( '/rest/v1.3/me/sites' )
			.query( true )
			.reply( 200, { sites: [ site( NOT_HTTP ) ], total: 1 } );

		const { sites } = await fetchPaginatedSites( 'all', sitesOptions );

		expect( sites[ 0 ].options.admin_url ).toBe( '' );
	} );
} );
