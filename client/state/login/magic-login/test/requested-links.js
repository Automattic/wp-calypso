/** @vitest-environment jsdom */
import { vi } from 'vitest';
import { forgetRequestedLink, rememberRequestedLink, wasLinkRequested } from '../requested-links';

describe( 'requested magic links', () => {
	beforeEach( () => {
		window.localStorage.clear();
	} );

	afterEach( () => {
		vi.useRealTimers();
	} );

	it( 'matches only the requested address, ignoring case and spaces', () => {
		rememberRequestedLink( ' User@Example.com ' );

		expect( wasLinkRequested( 'user@example.com' ) ).toBe( true );
		expect( wasLinkRequested( 'attacker@example.com' ) ).toBe( false );
		expect( wasLinkRequested( undefined ) ).toBe( false );
	} );

	it.each( [ 'constructor', '__proto__' ] )( 'does not match the inherited name %s', ( name ) => {
		expect( wasLinkRequested( name ) ).toBe( false );
	} );

	it( 'forgets one address and keeps the others', () => {
		rememberRequestedLink( 'user@example.com' );
		rememberRequestedLink( 'other@example.com' );

		forgetRequestedLink( 'User@Example.com' );

		expect( wasLinkRequested( 'user@example.com' ) ).toBe( false );
		expect( wasLinkRequested( 'other@example.com' ) ).toBe( true );
	} );

	it( 'expires after 15 minutes', () => {
		vi.useFakeTimers();
		rememberRequestedLink( 'user@example.com' );

		vi.advanceTimersByTime( 15 * 60 * 1000 );

		expect( wasLinkRequested( 'user@example.com' ) ).toBe( false );
		expect( window.localStorage.getItem( 'magic_login_requested_links' ) ).toBe( '{}' );
	} );
} );
