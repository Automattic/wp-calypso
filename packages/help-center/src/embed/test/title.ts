/**
 * @vitest-environment jsdom
 */

import { vi } from 'vitest';
import { blinkTitleWhileAway } from '../title';

describe( 'the title of the page of the embedded Help Center', () => {
	let isHidden: boolean;
	let hasFocus: boolean;

	function comeBack() {
		isHidden = false;
		hasFocus = true;
		document.dispatchEvent( new Event( 'visibilitychange' ) );
		window.dispatchEvent( new Event( 'focus' ) );
	}

	beforeEach( () => {
		vi.useFakeTimers();
		isHidden = false;
		hasFocus = true;
		Object.defineProperty( document, 'visibilityState', {
			configurable: true,
			get: () => ( isHidden ? 'hidden' : 'visible' ),
		} );
		vi.spyOn( document, 'hasFocus' ).mockImplementation( () => hasFocus );
		document.title = 'Help Center';
	} );

	afterEach( () => {
		// Stops any blinking a test left going.
		comeBack();
		vi.restoreAllMocks();
		vi.useRealTimers();
	} );

	it.each( [
		[ 'a window that lost the focus', () => ( hasFocus = false ) ],
		[ 'a hidden tab', () => ( isHidden = true ) ],
	] )( 'blinks with the notice in %s, until the person is back', ( _name, leave ) => {
		leave();
		blinkTitleWhileAway( 'New message' );
		expect( document.title ).toBe( 'New message' );

		vi.advanceTimersByTime( 1000 );
		expect( document.title ).toBe( 'Help Center' );
		vi.advanceTimersByTime( 1000 );
		expect( document.title ).toBe( 'New message' );

		comeBack();
		vi.advanceTimersByTime( 3000 );
		expect( document.title ).toBe( 'Help Center' );
	} );

	it( 'leaves the title alone while the person is on the page', () => {
		blinkTitleWhileAway( 'New message' );
		vi.advanceTimersByTime( 3000 );

		expect( document.title ).toBe( 'Help Center' );
	} );

	it( 'counts only a hidden tab in a frame, which is without the focus on a page in use', () => {
		vi.spyOn( window, 'parent', 'get' ).mockReturnValue( {} as Window );
		hasFocus = false;
		blinkTitleWhileAway( 'New message' );
		expect( document.title ).toBe( 'Help Center' );

		isHidden = true;
		blinkTitleWhileAway( 'New message' );
		expect( document.title ).toBe( 'New message' );
	} );

	it( 'goes back to a title the page gave itself meanwhile', () => {
		hasFocus = false;
		blinkTitleWhileAway( 'New message' );
		vi.advanceTimersByTime( 1000 );
		document.title = 'Chat with support';
		vi.advanceTimersByTime( 1000 );
		expect( document.title ).toBe( 'New message' );

		comeBack();
		expect( document.title ).toBe( 'Chat with support' );
	} );
} );
