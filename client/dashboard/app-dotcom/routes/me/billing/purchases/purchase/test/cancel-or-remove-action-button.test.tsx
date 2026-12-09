/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import { render } from '../../../../../../../test-utils';
import { CancelOrRemoveActionButton } from '../index';
import type { Purchase } from '@automattic/api-core';

// The rendering wrapper's default user has ID 1, so a purchase owned by user 1
// belongs to the current user.
function makePurchase( overrides: Partial< Purchase > = {} ): Purchase {
	return {
		ID: 1,
		user_id: 1,
		product_name: 'WordPress.com Business',
		product_slug: 'business-bundle',
		is_plan: true,
		subscription_status: 'active',
		expiry_status: 'auto-renewing',
		expiry_date: '2027-01-01',
		is_auto_renew_enabled: true,
		refund_amount: 0,
		...overrides,
	} as Purchase;
}

describe( '<CancelOrRemoveActionButton />', () => {
	test( 'renders nothing when the current user does not own the purchase', () => {
		const { container } = render(
			<CancelOrRemoveActionButton purchase={ makePurchase( { user_id: 2 } ) } />
		);
		expect( container ).toBeEmptyDOMElement();
	} );

	test( 'renders nothing for a subscription that is no longer active', () => {
		const { container } = render(
			<CancelOrRemoveActionButton
				purchase={ makePurchase( { subscription_status: 'inactive' } ) }
			/>
		);
		expect( container ).toBeEmptyDOMElement();
	} );

	test( 'shows only Cancel when auto-renew is on and no refund is available', () => {
		render( <CancelOrRemoveActionButton purchase={ makePurchase() } /> );

		expect( screen.getByRole( 'button', { name: 'Cancel' } ) ).toBeVisible();
		expect( screen.getByText( 'Cancel subscription' ) ).toBeVisible();
		expect( screen.getByText( /Stop future payments\. Keep plan features until/ ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'Remove' } ) ).toBeNull();
	} );

	test( 'shows only Remove when auto-renew is off', () => {
		render(
			<CancelOrRemoveActionButton purchase={ makePurchase( { is_auto_renew_enabled: false } ) } />
		);

		expect( screen.getByRole( 'button', { name: 'Remove' } ) ).toBeVisible();
		expect( screen.getByText( 'Remove plan' ) ).toBeVisible();
		expect( screen.getByText( 'Plan features will be removed immediately.' ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'Cancel' } ) ).toBeNull();
	} );

	test( 'forces Remove during the post-expiration grace period even when auto-renew is on', () => {
		render(
			<CancelOrRemoveActionButton
				purchase={ makePurchase( { expiry_status: 'expired', subscription_status: 'active' } ) }
			/>
		);

		expect( screen.getByRole( 'button', { name: 'Remove' } ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'Cancel' } ) ).toBeNull();
	} );

	test( 'keeps a single Cancel action (no second Remove CTA) when a refund is available with auto-renew on', () => {
		render( <CancelOrRemoveActionButton purchase={ makePurchase( { refund_amount: 96 } ) } /> );

		expect( screen.getByRole( 'button', { name: 'Cancel' } ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'Remove' } ) ).toBeNull();
	} );

	test( 'shows only Remove for a domain connection bundled with a plan', () => {
		render(
			<CancelOrRemoveActionButton
				purchase={ makePurchase( {
					product_name: 'Domain Connection',
					product_slug: 'domain_map',
					is_plan: false,
					expiry_status: 'included',
				} ) }
			/>
		);

		expect( screen.getByRole( 'button', { name: 'Remove' } ) ).toBeVisible();
		expect( screen.getByText( 'Remove Domain Connection' ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'Cancel' } ) ).toBeNull();
	} );

	test( 'renders nothing for a non-domain-connection purchase bundled with a plan', () => {
		const { container } = render(
			<CancelOrRemoveActionButton
				purchase={ makePurchase( {
					product_name: 'Professional Email',
					product_slug: 'wp_titan_mail_yearly',
					is_plan: false,
					expiry_status: 'included',
				} ) }
			/>
		);
		expect( container ).toBeEmptyDOMElement();
	} );

	test( 'hides Remove when is_manageable_by_user is false and auto-renew is off', () => {
		const { container } = render(
			<CancelOrRemoveActionButton
				purchase={ makePurchase( {
					is_manageable_by_user: false,
					is_auto_renew_enabled: false,
				} ) }
			/>
		);
		expect( container ).toBeEmptyDOMElement();
	} );

	test( 'hides Cancel when is_manageable_by_user is false and auto-renew is on', () => {
		const { container } = render(
			<CancelOrRemoveActionButton purchase={ makePurchase( { is_manageable_by_user: false } ) } />
		);
		expect( container ).toBeEmptyDOMElement();
	} );

	test( 'shows Cancel when is_manageable_by_user is true', () => {
		render(
			<CancelOrRemoveActionButton purchase={ makePurchase( { is_manageable_by_user: true } ) } />
		);
		expect( screen.getByRole( 'button', { name: 'Cancel' } ) ).toBeVisible();
	} );

	test( 'shows Cancel when the purchase has no is_manageable_by_user field', () => {
		render( <CancelOrRemoveActionButton purchase={ makePurchase() } /> );
		expect( screen.getByRole( 'button', { name: 'Cancel' } ) ).toBeVisible();
	} );

	test( 'renders nothing for a non-refundable domain transfer with auto-renew on', () => {
		const { container } = render(
			<CancelOrRemoveActionButton
				purchase={ makePurchase( {
					product_slug: 'domain_transfer',
					is_plan: false,
					refund_amount: 0,
				} ) }
			/>
		);
		expect( container ).toBeEmptyDOMElement();
	} );

	test( 'renders nothing for a host-managed plan', () => {
		const { container } = render(
			<CancelOrRemoveActionButton
				purchase={ makePurchase( { is_partner_managed: true, is_host_managed: true } ) }
			/>
		);
		expect( container ).toBeEmptyDOMElement();
	} );

	test( 'still offers Cancel for an agency-managed plan', () => {
		render(
			<CancelOrRemoveActionButton
				purchase={ makePurchase( { is_partner_managed: true, is_host_managed: false } ) }
			/>
		);
		expect( screen.getByRole( 'button', { name: 'Cancel' } ) ).toBeVisible();
	} );
} );
