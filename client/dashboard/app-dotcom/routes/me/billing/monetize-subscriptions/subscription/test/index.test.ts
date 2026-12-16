/**
 * @vitest-environment jsdom
 */

import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dispatch } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import nock from 'nock';
import { mockUserSettings, renderRoute } from '../../../../../../../test-utils/render-route';
import '..';
import type { MonetizeSubscription } from '@automattic/api-core';

const SUBSCRIPTION_ID = '7';

const subscription: MonetizeSubscription = {
	ID: SUBSCRIPTION_ID,
	currency: 'USD',
	end_date: '2027-01-01T00:00:00+00:00',
	product_id: '1',
	renew_interval: null,
	is_renewable: true,
	renewal_price: '5',
	site_id: '1',
	site_title: 'Example',
	site_url: 'https://example.com',
	start_date: '2026-01-01T00:00:00+00:00',
	status: 'active',
	title: 'Newsletter',
};

function renderDetails( overrides: Partial< MonetizeSubscription > = {} ) {
	mockUserSettings();
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( '/rest/v1.1/me/memberships/subscriptions' )
		.query( true )
		.reply( 200, { subscriptions: [ { ...subscription, ...overrides } ] } );

	renderRoute( `/me/billing/monetize-subscriptions/${ SUBSCRIPTION_ID }` );
}

function mockStopFailure() {
	nock( 'https://public-api.wordpress.com' )
		.post( `/rest/v1.1/me/memberships/subscriptions/${ SUBSCRIPTION_ID }/cancel` )
		.reply( 500, { error: 'unexpected', message: 'Nope' } );
}

describe( '<BillingMonetizeSubscriptionScreen>', () => {
	beforeEach( () => {
		dispatch( noticesStore ).removeAllNotices( 'snackbar' );
	} );

	test( 'offers support when a subscription can’t be removed', async () => {
		mockStopFailure();
		renderDetails();

		await userEvent.click( await screen.findByRole( 'button', { name: 'Remove' } ) );

		const snackbar = await screen.findByRole( 'button', { name: 'Dismiss this notice' } );
		expect( snackbar ).toHaveTextContent( 'There was a problem while stopping your subscription.' );
		expect(
			within( snackbar ).getByRole( 'link', { name: 'Please contact support' } )
		).toHaveAttribute( 'href', 'https://wordpress.com/support/contact' );
	} );

	test( 'says “product” when a one-time purchase can’t be removed', async () => {
		mockStopFailure();
		renderDetails( { is_renewable: false } );

		await userEvent.click( await screen.findByRole( 'button', { name: 'Remove' } ) );

		const snackbar = await screen.findByRole( 'button', { name: 'Dismiss this notice' } );
		expect( snackbar ).toHaveTextContent( 'There was a problem while removing your product.' );
	} );

	test( 'offers support when auto-renew can’t be turned on', async () => {
		nock( 'https://public-api.wordpress.com' )
			.post( `/rest/v1.1/me/memberships/subscriptions/${ SUBSCRIPTION_ID }/auto_renew/enable` )
			.reply( 500, { error: 'unexpected', message: 'Nope' } );
		renderDetails();

		await userEvent.click( await screen.findByRole( 'checkbox', { name: 'Enable auto-renew' } ) );

		const snackbar = await screen.findByRole( 'button', { name: 'Dismiss this notice' } );
		expect( snackbar ).toHaveTextContent( 'Failed to update your subscription.' );
		expect(
			within( snackbar ).getByRole( 'link', { name: 'Please contact support' } )
		).toHaveAttribute( 'href', 'https://wordpress.com/support/contact' );
	} );

	test( 'confirms a cancelled subscription', async () => {
		nock( 'https://public-api.wordpress.com' )
			.post( `/rest/v1.1/me/memberships/subscriptions/${ SUBSCRIPTION_ID }/auto_renew/disable` )
			.reply( 200, { subscription: { ...subscription, renew_interval: null } } );
		renderDetails( { renew_interval: 'month' } );

		await userEvent.click( await screen.findByRole( 'button', { name: 'Cancel' } ) );

		const snackbar = await screen.findByRole( 'button', { name: 'Dismiss this notice' } );
		expect( snackbar ).toHaveTextContent( 'Auto-renew has been disabled.' );
	} );
} );
