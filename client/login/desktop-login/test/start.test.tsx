/**
 * @vitest-environment jsdom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import DesktopLoginStart from '../start';
import { consumeDesktopLoginState } from '../state';

describe( 'DesktopLoginStart', () => {
	beforeEach( () => {
		window.sessionStorage.clear();
	} );

	it( 'stores the state it sends to the Desktop app when the login starts', () => {
		render( <DesktopLoginStart /> );

		const link = screen.getByRole( 'link', { name: 'Log in with WordPress.com' } );
		const url = new URL( link.getAttribute( 'href' ) ?? '', 'https://wordpress.com' );
		const state = url.searchParams.get( 'state' ) ?? undefined;

		expect( url.pathname ).toBe( '/desktop-start-login' );
		expect( state ).toBeTruthy();

		link.addEventListener( 'click', ( event ) => event.preventDefault() );
		fireEvent.click( link );

		expect( consumeDesktopLoginState( state ) ).toBe( true );
	} );

	it( 'stores nothing until the login starts', () => {
		render( <DesktopLoginStart /> );

		const link = screen.getByRole( 'link', { name: 'Log in with WordPress.com' } );
		const state =
			new URL( link.getAttribute( 'href' ) ?? '', 'https://wordpress.com' ).searchParams.get(
				'state'
			) ?? undefined;

		expect( consumeDesktopLoginState( state ) ).toBe( false );
	} );
} );
