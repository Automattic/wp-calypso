/**
 * @vitest-environment jsdom
 */
import { isSiteSpecRunRemembered, rememberSiteSpecRun } from '../site-spec-run';

describe( 'site-spec run memory', () => {
	beforeEach( () => {
		window.sessionStorage.clear();
	} );

	it( 'remembers a site by its slug and by its ID', () => {
		rememberSiteSpecRun( { siteSlug: 'example.wordpress.com', siteId: 123 } );

		expect( isSiteSpecRunRemembered( 'example.wordpress.com' ) ).toBe( true );
		expect( isSiteSpecRunRemembered( '123' ) ).toBe( true );
	} );

	it( 'does not know a site no flow handed over', () => {
		rememberSiteSpecRun( { siteSlug: 'example.wordpress.com', siteId: 123 } );

		expect( isSiteSpecRunRemembered( 'other.wordpress.com' ) ).toBe( false );
		expect( isSiteSpecRunRemembered( '456' ) ).toBe( false );
	} );

	it( 'keeps earlier sites when another is remembered', () => {
		rememberSiteSpecRun( { siteSlug: 'first.wordpress.com' } );
		rememberSiteSpecRun( { siteSlug: 'second.wordpress.com' } );

		expect( isSiteSpecRunRemembered( 'first.wordpress.com' ) ).toBe( true );
		expect( isSiteSpecRunRemembered( 'second.wordpress.com' ) ).toBe( true );
	} );

	it( 'ignores a missing site and a zero ID', () => {
		rememberSiteSpecRun( { siteSlug: null, siteId: 0 } );

		expect( window.sessionStorage.length ).toBe( 0 );
		expect( isSiteSpecRunRemembered( '0' ) ).toBe( false );
	} );

	it( 'reads a corrupted record as nothing remembered', () => {
		window.sessionStorage.setItem( 'site-spec-runs', '{not json' );

		expect( isSiteSpecRunRemembered( 'example.wordpress.com' ) ).toBe( false );
	} );
} );
