/**
 * @vitest-environment jsdom
 */
import { render, screen } from '@testing-library/react';
import DesktopLoginFinalize from '../finalize';

vi.mock( 'calypso/signup/wpcom-login-form', () => ( {
	default: ( { log, redirectTo }: { log: string; redirectTo: string } ) => (
		<div data-testid="login-form" data-log={ log } data-redirect-to={ redirectTo } />
	),
} ) );

describe( 'DesktopLoginFinalize', () => {
	beforeEach( () => {
		vi.spyOn( window, 'fetch' ).mockResolvedValue(
			new Response( JSON.stringify( { username: 'testuser' } ) )
		);
	} );

	afterEach( () => {
		vi.restoreAllMocks();
	} );

	it( 'logs in and lands on Home, without the token in the redirect', async () => {
		window.history.replaceState( null, '', '/log-in/desktop/finalize#access_token=token&state=s' );

		render( <DesktopLoginFinalize accessToken="token" /> );

		const form = await screen.findByTestId( 'login-form' );
		expect( form ).toHaveAttribute( 'data-log', 'testuser' );
		expect( form ).toHaveAttribute( 'data-redirect-to', `${ window.location.origin }/home` );
	} );
} );
