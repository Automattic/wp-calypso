/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockPreferences,
	mockSites,
	mockUserSettings,
	renderRoute,
} from '../../../../../../test-utils/render-route';
import '..';

describe( '/me/billing/purchases', () => {
	beforeEach( () => {
		mockPreferences();
		mockUserSettings();
		mockSites();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.2/me/payment-methods' )
			.query( true )
			.reply( 200, [] );
	} );

	test( 'renders', async () => {
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.2/upgrades' )
			.query( ( query ) => ! query.type )
			.reply( 200, [] );
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.2/upgrades' )
			.query( ( query ) => query.type === 'transferred' )
			.reply( 200, [] );

		renderRoute( '/me/billing/purchases' );

		expect( await screen.findByRole( 'heading', { name: 'Active upgrades' } ) ).toBeVisible();
	} );
} );
