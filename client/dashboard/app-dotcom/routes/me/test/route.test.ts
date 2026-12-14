/**
 * @vitest-environment jsdom
 */

import { screen, waitFor } from '@testing-library/react';
import nock from 'nock';
import { onTestFinished, vi } from 'vitest';
import { mockUserSettings, renderRoute } from '../../../../test-utils/render-route';
import '../notifications';

const unauthenticated = {
	error: 'authorization_required',
	message: 'An active access token must be used to query information about the current user.',
};

function mockTwoStep() {
	return nock( 'https://public-api.wordpress.com' ).get( '/rest/v1.1/me/two-step' ).query( true );
}

describe( '/me', () => {
	test( 'sends the user to reauthorize when their two-step session has expired', async () => {
		mockUserSettings();
		mockTwoStep().reply( 200, { two_step_reauthorization_required: true } );

		const { router } = renderRoute( '/me/notifications' );
		vi.spyOn( router, 'navigate' ).mockResolvedValue();

		await waitFor( () =>
			expect( router.navigate ).toHaveBeenCalledWith(
				expect.objectContaining( {
					href: expect.stringContaining( '/me/reauth-required' ),
					reloadDocument: true,
					replace: true,
				} )
			)
		);
	} );

	test( 'renders when only the two-step check fails', async () => {
		mockUserSettings();
		mockTwoStep().reply( 500, { error: 'internal_error', message: 'Something went wrong.' } );

		renderRoute( '/me/notifications' );

		expect( await screen.findByRole( 'heading', { name: 'Notifications' } ) ).toBeVisible();
	} );

	// While the router is pending for too long, the dashboard swaps the screen, even an error, for
	// its slow-navigation loader.
	test( 'shows an error and stops loading when the session is dead', async () => {
		mockTwoStep().reply( 403, unauthenticated );
		for ( const path of [ '/rest/v1.1/me/settings', '/rest/v1.1/me' ] ) {
			nock( 'https://public-api.wordpress.com' )
				.persist()
				.get( path )
				.query( true )
				.reply( 403, unauthenticated );
		}
		const errorLog = nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/logstash' )
			.reply( 200, {} );
		// The router always warns about a route that threw, except in production.
		const routerWarning = vi.spyOn( console, 'warn' ).mockImplementation( () => {} );
		onTestFinished( () => routerWarning.mockRestore() );

		const { router } = renderRoute( '/me/notifications', { onCaughtError: vi.fn() } );

		expect( await screen.findByRole( 'heading', { name: 'Something went wrong' } ) ).toBeVisible();
		await waitFor( () => expect( router.state.status ).toBe( 'idle' ) );
		await waitFor( () => expect( errorLog.isDone() ).toBe( true ) );
	} );
} );
