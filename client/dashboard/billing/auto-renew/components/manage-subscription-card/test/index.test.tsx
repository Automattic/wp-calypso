/**
 * @vitest-environment jsdom
 */

import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { render } from '../../../../../test-utils';
import { ManageSubscriptionCard } from '../index';
import type { Purchase } from '@automattic/api-core';

// The rendering wrapper's default user has ID 1, so a purchase owned by user 1
// belongs to the current user.

function makeRenewingPurchase( overrides: Partial< Purchase > = {} ): Purchase {
	return {
		ID: 1,
		user_id: 1,
		product_name: 'WordPress.com Personal',
		product_slug: 'personal-bundle',
		site_slug: 'example.com',
		is_plan: true,
		is_auto_renew_enabled: true,
		is_rechargeable: true,
		can_disable_auto_renew: true,
		can_reenable_auto_renewal: true,
		subscription_status: 'active',
		expiry_status: 'auto-renewing',
		renew_date: '2027-01-01T12:00:00+00:00',
		expiry_date: '2027-02-01T12:00:00+00:00',
		...overrides,
	} as Purchase;
}

function getToggleHelp() {
	const toggle = screen.getByRole( 'checkbox', { name: 'Enable auto-renew' } );
	return document.getElementById( toggle.getAttribute( 'aria-describedby' ) ?? '' );
}

function makeUnpaidPurchase( overrides: Partial< Purchase > = {} ): Purchase {
	return {
		ID: 1,
		user_id: 1,
		product_name: 'WordPress.com Personal',
		product_slug: 'personal-bundle',
		site_slug: 'example.com',
		is_plan: true,
		is_auto_renew_enabled: false,
		is_rechargeable: false,
		can_disable_auto_renew: false,
		can_reenable_auto_renewal: false,
		subscription_status: 'active',
		expiry_status: 'manual-renew',
		expiry_date: '2027-01-01',
		...overrides,
	} as Purchase;
}

const API = 'https://public-api.wordpress.com';

const domainPurchase = {
	ID: 1,
	user_id: 1,
	product_name: 'example.com',
	product_slug: 'dotcom_domain',
	is_auto_renew_enabled: false,
	is_rechargeable: true,
	can_disable_auto_renew: true,
	can_reenable_auto_renewal: true,
	subscription_status: 'active',
	expiry_status: 'manual-renew',
	expiry_date: '2027-02-01T12:00:00+00:00',
} as Purchase;

// Holds the response until `release` is called, so the test can check the in-flight state
// without `nock.delay()`, whose fixed timer the assertion would race.
const mockEnableAutoRenewPending = () => {
	let release!: () => void;
	const pending = new Promise< void >( ( resolve ) => {
		release = resolve;
	} );
	const scope = nock( API )
		.post( '/rest/v1.1/upgrades/1/enable-auto-renew' )
		.reply( 200, () => pending.then( () => ( { success: true, upgrade: {} } ) ) );
	return { scope, release };
};

// A partner-provisioned ("Jetpack Start") subscription, whose auto-renew and
// payment method are the partner's to manage.
function makePartnerPurchase( overrides: Partial< Purchase > = {} ): Purchase {
	return {
		ID: 1,
		user_id: 1,
		product_name: 'Jetpack Security Daily',
		product_slug: 'jetpack_security_t1_yearly',
		site_slug: 'example.com',
		is_plan: true,
		is_jetpack_plan_or_product: true,
		is_auto_renew_enabled: true,
		is_rechargeable: false,
		subscription_status: 'active',
		expiry_status: 'auto-renewing',
		expiry_date: '2027-01-01',
		is_partner_managed: true,
		is_host_managed: true,
		partner_name: 'Bluehost',
		partner_type: 'hosting_provider',
		...overrides,
	} as Purchase;
}

describe( '<ManageSubscriptionCard>', () => {
	describe( 'auto-renew help text', () => {
		test( 'explains the early renewal inline when the renewal date differs from the expiry date', async () => {
			render( <ManageSubscriptionCard purchase={ makeRenewingPurchase() } /> );

			expect( await screen.findByRole( 'link', { name: /Learn more/ } ) ).toBeVisible();
			expect( getToggleHelp() ).toHaveTextContent(
				'You will be billed on January 1, 2027. Your subscription is paid through February 1, 2027, but will be renewed prior to that date. Learn more'
			);
			expect( screen.queryByRole( 'button', { name: '' } ) ).not.toBeInTheDocument();
		} );

		test( 'shows only the billing date when the renewal date matches the expiry date', () => {
			render(
				<ManageSubscriptionCard
					purchase={ makeRenewingPurchase( { expiry_date: '2027-01-01T12:00:00+00:00' } ) }
				/>
			);

			expect( getToggleHelp() ).toHaveTextContent( /^You will be billed on January 1, 2027$/ );
			expect( screen.queryByRole( 'link', { name: /Learn more/ } ) ).not.toBeInTheDocument();
		} );
	} );

	describe( 'auto-renew without a payment method', () => {
		test( 'auto-renew off and un-reenableable offers an add payment method CTA instead of a dead toggle', () => {
			render( <ManageSubscriptionCard purchase={ makeUnpaidPurchase() } /> );

			expect( screen.getByText( 'Enable auto-renew' ) ).toBeVisible();
			expect( screen.getByText( 'Auto-renew needs a payment method.' ) ).toBeVisible();
			expect( screen.getByRole( 'button', { name: 'Add payment method' } ) ).toBeVisible();
			expect( screen.queryByRole( 'checkbox' ) ).not.toBeInTheDocument();
		} );

		test( 'auto-renew on without a payment method still shows the toggle', () => {
			render(
				<ManageSubscriptionCard
					purchase={ makeUnpaidPurchase( {
						is_auto_renew_enabled: true,
						can_disable_auto_renew: true,
						expiry_status: 'auto-renewing',
					} ) }
				/>
			);

			expect( screen.getByRole( 'checkbox', { name: 'Enable auto-renew' } ) ).toBeChecked();
			expect( screen.queryByText( 'Auto-renew needs a payment method.' ) ).not.toBeInTheDocument();
			expect(
				screen.getByText( 'Will not auto-renew because there is no payment method' )
			).toBeVisible();
			expect( screen.getByRole( 'button', { name: 'Add payment method' } ) ).toBeVisible();
		} );

		test( 'auto-renew on that cannot be disabled keeps the add payment method CTA', () => {
			render(
				<ManageSubscriptionCard
					purchase={ makeUnpaidPurchase( {
						is_auto_renew_enabled: true,
						expiry_status: 'auto-renewing',
					} ) }
				/>
			);

			expect( screen.getByText( 'Enable auto-renew' ) ).toBeVisible();
			expect( screen.getByText( 'Auto-renew needs a payment method.' ) ).toBeVisible();
			expect( screen.getByRole( 'button', { name: 'Add payment method' } ) ).toBeVisible();
		} );

		test( 'an in-app purchase gets no CTA, since its payment method lives in the app store', () => {
			render(
				<ManageSubscriptionCard
					purchase={ makeUnpaidPurchase( { is_auto_renew_enabled: true, is_iap_purchase: true } ) }
				/>
			);

			expect( screen.queryByText( 'Auto-renew needs a payment method.' ) ).not.toBeInTheDocument();
			expect(
				screen.queryByRole( 'button', { name: 'Add payment method' } )
			).not.toBeInTheDocument();
		} );

		test( 'a one-time purchase has no subscription to manage, so the card is not shown', () => {
			render(
				<>
					<span>Purchase settings</span>
					<ManageSubscriptionCard
						purchase={ makeUnpaidPurchase( { expiry_status: 'one-time-purchase' } ) }
					/>
				</>
			);

			expect( screen.getByText( 'Purchase settings' ) ).toBeVisible();
			expect( screen.queryByText( 'Enable auto-renew' ) ).not.toBeInTheDocument();
			expect( screen.queryByText( 'Auto-renew needs a payment method.' ) ).not.toBeInTheDocument();
		} );

		test( 'a re-enableable purchase keeps the toggle, so the CTA does not take over', () => {
			render(
				<ManageSubscriptionCard
					purchase={ makeUnpaidPurchase( {
						can_reenable_auto_renewal: true,
						is_rechargeable: true,
					} ) }
				/>
			);

			expect( screen.getByRole( 'checkbox', { name: 'Enable auto-renew' } ) ).toBeVisible();
			expect( screen.queryByText( 'Auto-renew needs a payment method.' ) ).not.toBeInTheDocument();
		} );
	} );

	describe( 'auto-renew toggle', () => {
		test( 'turns the toggle on and disables it while auto-renew is being enabled', async () => {
			const { scope, release } = mockEnableAutoRenewPending();

			render( <ManageSubscriptionCard purchase={ domainPurchase } /> );

			const getToggle = () => screen.getByRole( 'checkbox', { name: 'Enable auto-renew' } );
			expect( getToggle() ).not.toBeChecked();

			await userEvent.click( getToggle() );

			await waitFor( () => expect( getToggle() ).toBeChecked() );
			expect( getToggle() ).toBeDisabled();
			// The rest of the card keeps the confirmed state until the purchase is refetched.
			expect( screen.getByText( 'Expires on February 1, 2027.' ) ).toBeVisible();

			release();

			await waitFor( () => expect( scope.isDone() ).toBe( true ) );
			await waitFor( () => expect( getToggle() ).toBeEnabled() );
		} );

		test( 'turns off auto-renew and stays on the page', async () => {
			const scope = nock( API )
				.post( '/rest/v1.1/upgrades/1/disable-auto-renew' )
				.reply( 200, { success: true, upgrade: {} } );

			const { router } = render( <ManageSubscriptionCard purchase={ makeRenewingPurchase() } /> );

			await userEvent.click( screen.getByRole( 'checkbox', { name: 'Enable auto-renew' } ) );

			await waitFor( () => expect( scope.isDone() ).toBe( true ) );
			expect( router.history.location.href ).toBe( '/' );
		} );

		describe( 'with a scheduled downgrade', () => {
			const downgradingPurchase = {
				...domainPurchase,
				product_slug: 'value_bundle',
				is_auto_renew_enabled: true,
				expiry_status: 'auto-renewing',
				is_delayed_downgrade_pending: true,
				delayed_downgrade_to_product_slug: 'personal-bundle',
				bill_period_days: 365,
			} as Purchase;

			test( 'warns before turning off auto-renew and keeps it on when the warning is dismissed', async () => {
				render( <ManageSubscriptionCard purchase={ downgradingPurchase } /> );

				const toggle = screen.getByRole( 'checkbox', { name: 'Enable auto-renew' } );
				await userEvent.click( toggle );

				expect(
					screen.getByText(
						'Turning off auto-renew will cancel your scheduled downgrade to Personal. Your current plan will expire on February 1, 2027 instead.'
					)
				).toBeVisible();

				// The header's close button shares the label, so pick the one with visible text.
				await userEvent.click( screen.getByText( 'Keep auto-renew' ) );

				expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
				expect( toggle ).toBeChecked();
			} );

			test( 'turns off auto-renew once the warning is confirmed', async () => {
				const scope = nock( API )
					.post( '/rest/v1.1/upgrades/1/disable-auto-renew' )
					.reply( 200, { success: true, upgrade: {} } );

				render( <ManageSubscriptionCard purchase={ downgradingPurchase } /> );

				await userEvent.click( screen.getByRole( 'checkbox', { name: 'Enable auto-renew' } ) );
				await userEvent.click( screen.getByRole( 'button', { name: 'Turn off auto-renew' } ) );

				await waitFor( () => expect( scope.isDone() ).toBe( true ) );
				expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
			} );
		} );
	} );

	describe( 'partner-managed purchase', () => {
		test( 'hides the card, so no auto-renew or payment method controls', () => {
			const { container } = render( <ManageSubscriptionCard purchase={ makePartnerPurchase() } /> );
			expect( container ).toBeEmptyDOMElement();
		} );

		test( 'hides the card for an agency-managed purchase too, since the agency does the buying', () => {
			const purchase = makePartnerPurchase( {
				is_host_managed: false,
				partner_name: 'Some Agency',
				partner_type: 'a4a_agency',
			} );

			const { container } = render( <ManageSubscriptionCard purchase={ purchase } /> );
			expect( container ).toBeEmptyDOMElement();
		} );

		test( 'keeps the card for a purchase WordPress.com bills', () => {
			// Covers both an ordinary purchase and an A4A store purchase: the backend
			// reports `is_partner_managed` as false for each.
			const purchase = makePartnerPurchase( {
				is_partner_managed: false,
				is_host_managed: false,
			} );

			render( <ManageSubscriptionCard purchase={ purchase } /> );

			expect( screen.getByRole( 'button', { name: 'Add payment method' } ) ).toBeVisible();
		} );
	} );
} );
