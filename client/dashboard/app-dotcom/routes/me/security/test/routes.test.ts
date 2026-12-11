/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockUserSettings, renderRoute } from '../../../../../test-utils/render-route';
import '..';

describe( '/me/security', () => {
	beforeEach( () => {
		mockUserSettings();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/me/account-recovery' )
			.query( true )
			.reply( 200, {} );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/me/connected-applications' )
			.query( true )
			.reply( 200, { connected_applications: [] } );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/me/ssh-keys' )
			.query( true )
			.reply( 200, [] );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/me/legacy-contacts' )
			.query( true )
			.reply( 200, [] );
	} );

	test( 'renders', async () => {
		renderRoute( '/me/security' );

		expect( await screen.findByRole( 'heading', { name: 'Security' } ) ).toBeVisible();
	} );
} );
