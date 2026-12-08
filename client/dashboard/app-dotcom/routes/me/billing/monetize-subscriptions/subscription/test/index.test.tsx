/**
 * @vitest-environment jsdom
 */

import { monetizeSubscriptionsQuery, queryClient } from '@automattic/api-queries';
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory, createRouter } from '@tanstack/react-router';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dispatch } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import nock from 'nock';
import { vi } from 'vitest';
import { AnalyticsProvider } from '../../../../../../../app/analytics';
import { AUTH_QUERY_KEY, AuthContext } from '../../../../../../../app/auth';
import { APP_CONTEXT_DEFAULT_CONFIG, AppProvider } from '../../../../../../../app/context';
import { createRouteTree } from '../../../../../../../app/router';
import { defaultUser } from '../../../../../../../test-utils';
import type { AppConfig } from '../../../../../../../app/context';
import type { MonetizeSubscription } from '@automattic/api-core';

const SUBSCRIPTION_ID = '7';

const config: AppConfig = {
	...APP_CONTEXT_DEFAULT_CONFIG,
	supports: {
		...APP_CONTEXT_DEFAULT_CONFIG.supports,
		me: { billing: { monetizeSubscriptions: true }, security: false, apps: false },
	},
};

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

// The page reads its params from the real route, and the app's root renders the snackbars.
async function renderDetails( overrides: Partial< MonetizeSubscription > = {} ) {
	queryClient.setQueryData( AUTH_QUERY_KEY, defaultUser );
	queryClient.setQueryData( monetizeSubscriptionsQuery().queryKey, [
		{ ...subscription, ...overrides },
	] );
	// The `/me` routes load the account settings first.
	nock( 'https://public-api.wordpress.com' ).get( '/rest/v1.1/me/settings' ).reply( 200, {} );
	const router = createRouter( {
		routeTree: createRouteTree( config ),
		history: createMemoryHistory( {
			initialEntries: [ `/me/billing/monetize-subscriptions/${ SUBSCRIPTION_ID }` ],
		} ),
		context: { config },
	} );
	await router.load();

	render(
		<QueryClientProvider client={ queryClient }>
			<AppProvider config={ config }>
				<AnalyticsProvider client={ { recordTracksEvent: vi.fn(), recordPageView: vi.fn() } }>
					<AuthContext.Provider value={ { user: defaultUser, logout: vi.fn() } }>
						<RouterProvider router={ router } />
					</AuthContext.Provider>
				</AnalyticsProvider>
			</AppProvider>
		</QueryClientProvider>
	);
}

function mockStopFailure() {
	nock( 'https://public-api.wordpress.com' )
		.post( `/rest/v1.1/me/memberships/subscriptions/${ SUBSCRIPTION_ID }/cancel` )
		.reply( 500, { error: 'unexpected', message: 'Nope' } );
}

describe( '<MonetizeSubscriptionDetails>', () => {
	afterEach( () => {
		queryClient.clear();
		dispatch( noticesStore ).removeAllNotices( 'snackbar' );
	} );

	test( 'offers support when a subscription can’t be removed', async () => {
		mockStopFailure();
		await renderDetails();

		await userEvent.click( await screen.findByRole( 'button', { name: 'Remove' } ) );

		const snackbar = await screen.findByRole( 'button', { name: 'Dismiss this notice' } );
		expect( snackbar ).toHaveTextContent( 'There was a problem while stopping your subscription.' );
		expect(
			within( snackbar ).getByRole( 'link', { name: 'Please contact support' } )
		).toHaveAttribute( 'href', 'https://wordpress.com/support/contact' );
	} );

	test( 'says “product” when a one-time purchase can’t be removed', async () => {
		mockStopFailure();
		await renderDetails( { is_renewable: false } );

		await userEvent.click( await screen.findByRole( 'button', { name: 'Remove' } ) );

		const snackbar = await screen.findByRole( 'button', { name: 'Dismiss this notice' } );
		expect( snackbar ).toHaveTextContent( 'There was a problem while removing your product.' );
	} );

	test( 'offers support when auto-renew can’t be turned on', async () => {
		nock( 'https://public-api.wordpress.com' )
			.post( `/rest/v1.1/me/memberships/subscriptions/${ SUBSCRIPTION_ID }/auto_renew/enable` )
			.reply( 500, { error: 'unexpected', message: 'Nope' } );
		await renderDetails();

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
		await renderDetails( { renew_interval: 'month' } );

		await userEvent.click( await screen.findByRole( 'button', { name: 'Cancel' } ) );

		const snackbar = await screen.findByRole( 'button', { name: 'Dismiss this notice' } );
		expect( snackbar ).toHaveTextContent( 'Auto-renew has been disabled.' );
	} );
} );
