/**
 * @vitest-environment jsdom
 */
import { vi, type MockInstance } from 'vitest';
import { isHttpUrl, openStatsExternalUrl } from '../open-stats-external-url';

describe( 'isHttpUrl', () => {
	it.each( [
		'https://example.com/a',
		'http://example.com',
		'HTTPS://example.com',
		'//example.com/a',
		'/wp-content/uploads/x.pdf',
	] )( 'accepts %s', ( url ) => {
		expect( isHttpUrl( url ) ).toBe( true );
	} );

	it.each( [
		'javascript:void(0)',
		'JavaScript:void(0)',
		' javascript:void(0)',
		'data:text/html,x',
		'vbscript:x',
		'mailto:a@example.com',
		'',
		null,
		undefined,
	] )( 'rejects %p', ( url ) => {
		expect( isHttpUrl( url ) ).toBe( false );
	} );
} );

describe( 'openStatsExternalUrl', () => {
	let openSpy: MockInstance;

	beforeEach( () => {
		openSpy = vi.spyOn( window, 'open' ).mockImplementation( () => null );
	} );

	afterEach( () => {
		openSpy.mockRestore();
	} );

	it( 'opens an http(s) URL in a new tab without opener access', () => {
		openStatsExternalUrl( 'https://example.com/a' );

		expect( openSpy ).toHaveBeenCalledTimes( 1 );
		expect( openSpy ).toHaveBeenCalledWith(
			'https://example.com/a',
			'_blank',
			'noopener,noreferrer'
		);
	} );

	it( 'does nothing for other schemes', () => {
		openStatsExternalUrl( 'data:text/html,x' );

		expect( openSpy ).not.toHaveBeenCalled();
	} );
} );
