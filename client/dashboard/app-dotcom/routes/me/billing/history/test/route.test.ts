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

describe( '/me/billing/history', () => {
	beforeEach( () => {
		mockPreferences();
		mockUserSettings();
		mockSites();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/domains/supported-countries' )
			.query( true )
			.reply( 200, [] );
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.3/me/billing-history/past' )
			.query( true )
			.reply( 200, { billing_history: [] } );
	} );

	test( 'renders', async () => {
		renderRoute( '/me/billing/history' );

		expect( await screen.findByRole( 'heading', { name: 'Billing history' } ) ).toBeVisible();
	} );
} );
