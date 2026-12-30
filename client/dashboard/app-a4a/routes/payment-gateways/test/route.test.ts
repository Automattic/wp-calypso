/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockAgency,
	mockAgencySitesWithPlugins,
	mockLicenses,
	renderRoute,
	testAgency,
} from '../../../../test-utils/render-route';
import '..';
import '../../layout';

describe( '/payment-gateways', () => {
	beforeEach( () => {
		mockAgencySitesWithPlugins();
		mockLicenses();
	} );

	test( 'renders', async () => {
		renderRoute( '/payment-gateways', { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Payment gateways' } ) ).toBeVisible();
	} );

	test( 'redirects from /woopayments, and opens the WooPayments site picker when asked to', async () => {
		mockAgency( { ...testAgency, approval_status: 'approved' } );
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/wpcom/v2/jetpack-agency/sites' )
			.query( true )
			.reply( 200, { sites: [], total: 0 } );

		renderRoute( '/woopayments?add-woopayments-to-site=true', { app: 'a4a' } );

		expect(
			await screen.findByRole( 'dialog', {
				name: 'Which site would you like to add WooPayments to?',
			} )
		).toBeVisible();
	} );
} );
