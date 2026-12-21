/**
 * @vitest-environment jsdom
 */
import { browserLocation } from '@automattic/calypso-url';
import { vi } from 'vitest';
import { redirectToMigrationFlow } from '../controller';

describe( 'redirectToMigrationFlow', () => {
	let locationReplace;

	beforeEach( () => {
		locationReplace = vi.spyOn( browserLocation, 'replace' ).mockImplementation( () => {} );
	} );

	afterEach( () => {
		vi.restoreAllMocks();
	} );

	it( 'passes a source site slug from the URL as the source address, but not a site ID', () => {
		redirectToMigrationFlow( {
			params: { site_id: 'example.com', sourceSiteId: 'source.example::blog' },
			query: {},
		} );
		redirectToMigrationFlow( {
			params: { site_id: 'example.com', sourceSiteId: '123' },
			query: {},
		} );

		expect( locationReplace.mock.calls ).toEqual( [
			[ '/setup/site-migration?siteSlug=example.com&from=source.example%2Fblog' ],
			[ '/setup/site-migration?siteSlug=example.com' ],
		] );
	} );
} );
