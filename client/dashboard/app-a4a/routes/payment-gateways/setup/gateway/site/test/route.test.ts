/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockAgencySitesWithPlugins,
	mockLicenses,
	mockSite,
	renderRoute,
	testSite,
} from '../../../../../../../test-utils/render-route';
import '..';
import '../../../../../layout';
import '../../../../';
import type { AgencySiteWithPlugin } from '@automattic/api-core';

function mockSetup() {
	mockSite();
	mockAgencySitesWithPlugins( [ { blog_id: testSite.ID } as AgencySiteWithPlugin ] );
	mockLicenses();
	nock( 'https://public-api.wordpress.com' )
		.get( `/wp/v2/sites/${ testSite.ID }/plugins` )
		.query( true )
		.reply( 200, [] );
}

describe( '/payment-gateways/setup/$gateway/$siteId', () => {
	test( 'renders', async () => {
		mockSetup();

		renderRoute( `/payment-gateways/setup/stripe/${ testSite.ID }`, { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Set up Stripe' } ) ).toBeVisible();
	} );

	test( 'redirects to the page for an unknown gateway', async () => {
		mockAgencySitesWithPlugins();
		mockLicenses();

		renderRoute( `/payment-gateways/setup/paypal/${ testSite.ID }`, { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Payment gateways' } ) ).toBeVisible();
	} );

	test( 'redirects the old WooPayments address', async () => {
		mockSetup();

		renderRoute( `/woopayments/setup/${ testSite.ID }`, { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Set up WooPayments' } ) ).toBeVisible();
	} );
} );
