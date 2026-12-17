/**
 * @vitest-environment jsdom
 * @vitest-environment-options {"url": "http://localhost/"}
 */
import page from '@automattic/calypso-router';
import { browserLocation } from '@automattic/calypso-url';
import { type MockInstance, vi } from 'vitest';
import { navigate } from '..';

describe( 'navigate', () => {
	let showSpy: MockInstance;
	let openSpy: MockInstance;

	beforeEach( () => {
		window.history.replaceState( null, '', '/sites' );
		vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
		showSpy = vi.spyOn( page, 'show' ).mockImplementation( () => undefined as never );
		openSpy = vi.spyOn( window, 'open' ).mockImplementation( () => null );
	} );

	afterEach( () => {
		vi.restoreAllMocks();
		window.history.replaceState( null, '', '/' );
		page.current = '';
	} );

	it( 'does a full page load for same-origin paths when the page.js router is not running', () => {
		page.current = '';

		navigate( '/me/account' );

		expect( browserLocation.assign ).toHaveBeenCalledWith( '/me/account' );
		expect( showSpy ).not.toHaveBeenCalled();
	} );

	it( 'uses client-side routing for same-origin paths when the page.js router is running', () => {
		page.current = '/sites';

		navigate( '/me/account' );

		expect( showSpy ).toHaveBeenCalledWith( '/me/account' );
		expect( browserLocation.assign ).not.toHaveBeenCalled();
	} );

	it( 'opens external https URLs', () => {
		navigate( 'https://example.com/' );

		expect( openSpy ).toHaveBeenCalledWith( expect.stringContaining( 'example.com' ), '_self' );
	} );

	it.each( [
		'javascript:alert(1)',
		'JaVaScRiPt:%0Aalert(1)',
		' javascript:alert(1)',
		'data:text/html,<script>alert(1)</script>',
	] )( 'does not navigate to %s', ( path ) => {
		page.current = '/sites';

		navigate( path );
		navigate( path, true );
		navigate( path, false, true );

		expect( openSpy ).not.toHaveBeenCalled();
		expect( showSpy ).not.toHaveBeenCalled();
		expect( browserLocation.assign ).not.toHaveBeenCalled();
	} );
} );
