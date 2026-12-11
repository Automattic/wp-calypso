/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockUserSettings, renderRoute } from '../../../../../../test-utils/render-route';
import '..';

describe( '/me/security/password', () => {
	beforeEach( () => {
		mockUserSettings();
		nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/me/settings/password/validate' )
			.query( true )
			.reply( 200, { passed: true, test_results: { failed: [] } } );
	} );

	test( 'renders', async () => {
		renderRoute( '/me/security/password' );

		expect( await screen.findByRole( 'heading', { name: 'Password' } ) ).toBeVisible();
	} );
} );
