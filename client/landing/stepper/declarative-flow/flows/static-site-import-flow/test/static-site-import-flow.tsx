/**
 * @vitest-environment jsdom
 */
import { browserLocation } from '@automattic/calypso-url';
import { vi } from 'vitest';
import staticSiteImportFlow from '../static-site-import-flow';

describe( 'static-site-import flow', () => {
	const open = ( url: string ) => {
		window.history.replaceState( null, '', url );
		return staticSiteImportFlow.initialize();
	};

	beforeEach( () => {
		vi.spyOn( browserLocation, 'replace' ).mockImplementation( () => {} );
	} );

	afterEach( () => {
		vi.restoreAllMocks();
		window.history.replaceState( null, '', '/' );
	} );

	it.each( [
		[
			'plans, starting a fresh session',
			'/setup/static-site-import/plans?from=example.com&platform=wix&sessionId=abc',
			'/setup/site-migration/site-migration-identify?from=example.com&platform=wix&start=true&staticSiteImportable=true',
		],
		[
			'a checkout return to reading, keeping its site',
			'/setup/static-site-import/static-site-import-reading?from=example.com&platform=wix&newSite=1&siteId=42',
			'/setup/site-migration/site-migration-identify?from=example.com&platform=wix&newSite=1&siteId=42&start=true&staticSiteImportable=true',
		],
		[
			'a WordPress source, to be checked again',
			'/setup/static-site-import/plans?from=example.com&platform=wordpress',
			'/setup/site-migration/site-migration-identify?from=example.com&platform=wordpress&start=true',
		],
		[
			'a localized link without a step',
			'/setup/static-site-import/es?from=example.com&platform=wix',
			'/setup/site-migration/site-migration-identify/es?from=example.com&platform=wix&start=true&staticSiteImportable=true',
		],
		[
			'a localized link',
			'/setup/static-site-import/plans/es?from=example.com',
			'/setup/site-migration/site-migration-identify/es?from=example.com&start=true',
		],
	] )( 'sends %s to site-migration’s identify, which checks the source', ( _, from, to ) => {
		expect( open( from ) ).toBe( false );
		expect( browserLocation.replace ).toHaveBeenCalledWith( to );
	} );
} );
