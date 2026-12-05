/**
 * @vitest-environment jsdom
 */
import { vi, type MockInstance } from 'vitest';
import { openStatsExternalUrl } from '../open-stats-external-url';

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
