/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockSupportedCountries,
	mockUserSettings,
	renderRoute,
} from '../../../../../../test-utils/render-route';
import '..';

describe( '/me/billing/tax-details', () => {
	beforeEach( () => {
		mockUserSettings();
		mockSupportedCountries();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/geo/' )
			.query( true )
			.reply( 200, { country_short: 'US' } );
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.1/me/vat-info' )
			.query( true )
			.reply( 200, {} );
	} );

	test( 'renders', async () => {
		renderRoute( '/me/billing/tax-details' );

		expect( await screen.findByRole( 'heading', { name: 'Tax details' } ) ).toBeVisible();
	} );
} );
