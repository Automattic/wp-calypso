/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockUserSettings, renderRoute } from '../../../../test-utils/render-route';
import '../../../../../../me/billing-tax-details';

describe( '/me/billing/tax-details', () => {
	beforeEach( () => {
		mockUserSettings();
		nock( 'https://public-api.wordpress.com' )
			.get( '/geo/' )
			.query( true )
			.reply( 200, { country_short: 'US' } );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/domains/supported-countries' )
			.query( true )
			.reply( 200, [] );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/me/vat-info' )
			.query( true )
			.reply( 200, {} );
	} );

	test( 'renders', async () => {
		await renderRoute( '/me/billing/tax-details' );

		expect( await screen.findByRole( 'heading', { name: 'Tax details' } ) ).toBeVisible();
	} );
} );
