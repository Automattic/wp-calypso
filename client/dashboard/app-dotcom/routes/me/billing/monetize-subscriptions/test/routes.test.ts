/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockUserSettings, renderRoute } from '../../../../../../test-utils/render-route';
import '..';

describe( '/me/billing/monetize-subscriptions', () => {
	beforeEach( () => {
		mockUserSettings();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.1/me/memberships/subscriptions' )
			.query( true )
			.reply( 200, { subscriptions: [] } );
	} );

	test( 'renders', async () => {
		renderRoute( '/me/billing/monetize-subscriptions' );

		expect(
			await screen.findByRole( 'heading', { name: 'Memberships & donations' } )
		).toBeVisible();
	} );
} );
