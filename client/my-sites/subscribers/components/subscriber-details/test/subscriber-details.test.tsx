/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import { vi } from 'vitest';
import uiReducer from 'calypso/state/ui/reducer';
import { renderWithProvider } from '../../../../../test-helpers/testing-library';
import SubscriberDetails from '../subscriber-details';

vi.mock( '../../../hooks', async () => ( {
	useSubscriptionPlans: ( await import( '../../../hooks/use-subscription-plans' ) ).default,
} ) );

const siteId = 1;

const initialState = {
	sites: { items: {} },
	ui: { selectedSiteId: siteId },
};

const baseSubscriber = {
	user_id: 123,
	subscription_id: 456,
	subscription_status: 'active',
	email_address: 'test@example.com',
	avatar: '',
	display_name: 'Test User',
	date_subscribed: '2026-01-01T00:00:00Z',
	plans: [],
};

function renderDetails( props = {} ) {
	return renderWithProvider(
		<SubscriberDetails subscriber={ baseSubscriber } siteId={ siteId } { ...props } />,
		{
			initialState,
			reducers: { ui: uiReducer },
		}
	);
}

describe( 'SubscriberDetails', () => {
	it( 'shows the comp button when onCompSubscription is provided', () => {
		renderDetails( { onCompSubscription: vi.fn() } );

		expect( screen.getByRole( 'button', { name: 'Comp a subscription' } ) ).toBeVisible();
	} );

	it( 'hides the comp button when onCompSubscription is undefined', () => {
		renderDetails();

		expect(
			screen.queryByRole( 'button', { name: 'Comp a subscription' } )
		).not.toBeInTheDocument();
	} );

	it.each( [
		[ 'null renew_interval', null, null, 'Donation - one time (€25)', 'One-time' ],
		[ 'one-time renew_interval', 'one-time', null, 'Donation - one time (€25)', 'One-time' ],
		[ 'inactive recurring', null, '1 month', 'Donation - Monthly (€25)', 'Auto-renews' ],
	] )(
		'shows %s plan and period label',
		( _label, renew_interval, inactive_renew_interval, plan, period ) => {
			const plans = [
				{
					is_comp: false,
					paid_subscription_id: '1',
					status: 'active',
					title: 'Donation',
					currency: 'EUR',
					renewal_period: '',
					renewal_price: 25,
					renew_interval,
					inactive_renew_interval,
					start_date: '2026-01-01',
					end_date: null,
				},
			];
			renderDetails( { subscriber: { ...baseSubscriber, plans } } );
			expect( screen.getByText( plan ) ).toBeVisible();
			expect( screen.getByText( period ) ).toBeVisible();
		}
	);
} );
