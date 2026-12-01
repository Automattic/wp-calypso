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

	it( 'loads the page after a delay, and counts as loading from the start', () => {
		loadWholePage( '/destination' );

		expect( isLoadingWholePage() ).toBe( true );
		expect( window.location.href ).toBe( '/start' );

		vi.runAllTimers();

		expect( isLoadingWholePage() ).toBe( true );
		expect( window.location.href ).toBe( '/destination' );
	} );

	it( 'drops an earlier load for a later one', () => {
		const canLeave = vi.fn( () => true );
		loadWholePage( '/earlier', canLeave );
		loadWholePage( '/later' );

		vi.runAllTimers();

		expect( canLeave ).not.toHaveBeenCalled();
		expect( window.location.href ).toBe( '/later' );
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
