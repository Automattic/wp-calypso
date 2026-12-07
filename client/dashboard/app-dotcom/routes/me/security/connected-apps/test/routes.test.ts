/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockUserSettings, renderRoute } from '../../../../test-utils/render-route';
import '../../../../../../me/security-connected-apps';

describe( '/me/security/connected-apps', () => {
	beforeEach( () => {
		mockUserSettings();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/me/connected-applications' )
			.query( true )
			.reply( 200, { connected_applications: [] } );
	} );

	test( 'renders', async () => {
		await renderRoute( '/me/security/connected-apps' );

		expect(
			await screen.findByRole( 'heading', { name: 'Connected applications' } )
		).toBeVisible();
	} );
} );
