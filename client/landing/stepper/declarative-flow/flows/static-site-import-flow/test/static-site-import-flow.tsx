/**
 * @vitest-environment jsdom
 */
import { vi } from 'vitest';
import staticSiteImportFlow from '../static-site-import-flow';

const originalLocation = window.location;

describe( 'static-site-import flow', () => {
	const open = ( url: string ) => {
		const { pathname, search } = new URL( url, 'https://wordpress.com' );
		Object.defineProperty( window, 'location', {
			value: { ...originalLocation, pathname, search, replace: vi.fn() },
			writable: true,
		} );
		return staticSiteImportFlow.initialize();
	};

	afterEach( () => {
		Object.defineProperty( window, 'location', { value: originalLocation, writable: true } );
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
		expect( window.location.replace ).toHaveBeenCalledWith( to );
	} );
} );
