/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockSites,
	mockSupportedCountries,
	mockUserSettings,
	renderRoute,
} from '../../../../../../test-utils/render-route';
import '..';

describe( '/me/billing/history', () => {
	beforeEach( () => {
		mockUserSettings();
		mockSites();
		mockSupportedCountries();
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
