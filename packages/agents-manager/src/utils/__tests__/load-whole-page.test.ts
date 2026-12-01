import { vi } from 'vitest';
import { isLoadingWholePage, loadWholePage } from '../load-whole-page';

describe( 'loadWholePage', () => {
	beforeEach( () => {
		vi.useFakeTimers();
		vi.stubGlobal( 'location', { href: '/start' } );
	} );

	afterEach( () => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	} );

	it( 'loads the page after the delay, and is loading from the start', () => {
		loadWholePage( '/destination' );

		expect( isLoadingWholePage() ).toBe( true );
		expect( window.location.href ).toBe( '/start' );

		vi.runAllTimers();

		expect( isLoadingWholePage() ).toBe( true );
		expect( window.location.href ).toBe( '/destination' );
	} );

	it( 'drops the load when the page can no longer be left', () => {
		loadWholePage( '/destination', () => false );
		vi.runAllTimers();

		expect( isLoadingWholePage() ).toBe( false );
		expect( window.location.href ).toBe( '/start' );
	} );

	it( 'drops the load when the user moved on', () => {
		loadWholePage( '/destination' );
		window.location.href = '/elsewhere';
		vi.runAllTimers();

		expect( isLoadingWholePage() ).toBe( false );
		expect( window.location.href ).toBe( '/elsewhere' );
	} );
} );
