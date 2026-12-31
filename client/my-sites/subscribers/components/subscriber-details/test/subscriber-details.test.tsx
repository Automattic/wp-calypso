/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import { vi } from 'vitest';
import uiReducer from 'calypso/state/ui/reducer';
import { renderWithProvider } from '../../../../../test-helpers/testing-library';
import SubscriberDetails from '../subscriber-details';

const mockUseSubscriptionPlans = vi.fn();

vi.mock( '../../../hooks', () => ( {
	useSubscriptionPlans: () => mockUseSubscriptionPlans(),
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
	beforeEach( () => {
		mockUseSubscriptionPlans.mockReturnValue( [
			{
				title: 'Free',
				plan: 'Free Plan',
				is_free: true,
				is_complimentary: false,
				is_one_time: false,
			},
		] );
	} );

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

	it( 'shows One-time period for a one-time donation', () => {
		mockUseSubscriptionPlans.mockReturnValue( [
			{
				title: 'Donation',
				plan: 'one time (€25)',
				is_free: false,
				is_complimentary: false,
				is_one_time: true,
				endDate: null,
			},
		] );

		renderDetails();

		expect( screen.getByText( 'One-time' ) ).toBeVisible();
		expect( screen.queryByText( 'Auto-renews' ) ).not.toBeInTheDocument();
	} );

	it( 'shows Auto-renews period for a recurring paid subscription without an endDate', () => {
		mockUseSubscriptionPlans.mockReturnValue( [
			{
				title: 'Monthly',
				plan: 'Monthly ($5)',
				is_free: false,
				is_complimentary: false,
				is_one_time: false,
				endDate: null,
			},
		] );

		renderDetails();

		expect( screen.getByText( 'Auto-renews' ) ).toBeVisible();
		expect( screen.queryByText( 'One-time' ) ).not.toBeInTheDocument();
	} );
} );
