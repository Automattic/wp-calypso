import { browserLocation } from '@automattic/calypso-url';
import { vi } from 'vitest';
import { isLoadingWholePage, loadWholePage } from '../load-whole-page';

describe( 'loadWholePage', () => {
	beforeEach( () => {
		vi.useFakeTimers();
		window.history.replaceState( null, '', '/start' );
		vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
	} );

	afterEach( () => {
		vi.useRealTimers();
		vi.restoreAllMocks();
		window.history.replaceState( null, '', '/' );
	} );

	it( 'loads the page after a delay, and counts as loading from the start', () => {
		loadWholePage( '/destination' );

		expect( isLoadingWholePage() ).toBe( true );
		expect( browserLocation.assign ).not.toHaveBeenCalled();

		vi.runAllTimers();

		expect( isLoadingWholePage() ).toBe( true );
		expect( browserLocation.assign ).toHaveBeenCalledWith( '/destination' );
	} );

	it( 'drops an earlier load for a later one', () => {
		const canLeave = vi.fn( () => true );
		loadWholePage( '/earlier', canLeave );
		loadWholePage( '/later' );

		vi.runAllTimers();

		expect( canLeave ).not.toHaveBeenCalled();
		expect( browserLocation.assign ).toHaveBeenCalledTimes( 1 );
		expect( browserLocation.assign ).toHaveBeenCalledWith( '/later' );
	} );

	it( 'drops the load when the page can no longer be left', () => {
		loadWholePage( '/destination', () => false );

		vi.runAllTimers();

		expect( isLoadingWholePage() ).toBe( false );
		expect( browserLocation.assign ).not.toHaveBeenCalled();
	} );

	it( 'drops the load when the user moved on', () => {
		loadWholePage( '/destination' );
		window.history.replaceState( null, '', '/elsewhere' );

		vi.runAllTimers();

		expect( isLoadingWholePage() ).toBe( false );
		expect( browserLocation.assign ).not.toHaveBeenCalled();
	} );
} );
