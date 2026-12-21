/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import { PurchasePaymentMethod } from '..';
import { render } from '../../../../../test-utils';
import type { Purchase } from '@automattic/api-core';

function makePurchase( overrides: Partial< Purchase > = {} ): Purchase {
	return {
		ID: 1,
		user_id: 1,
		product_name: 'WordPress.com Personal',
		product_slug: 'personal-bundle',
		site_slug: 'example.com',
		is_rechargeable: false,
		subscription_status: 'active',
		expiry_status: 'manual-renew',
		expiry_date: '2027-01-01',
		...overrides,
	} as Purchase;
}

describe( 'PurchasePaymentMethod', () => {
	test( 'a renewable purchase without a payment method links to add one', () => {
		render( <PurchasePaymentMethod purchase={ makePurchase() } /> );

		expect( screen.getByRole( 'link', { name: 'Add payment method' } ) ).toBeVisible();
	} );

	test( 'a one-time purchase does not ask for a payment method', () => {
		render(
			<PurchasePaymentMethod purchase={ makePurchase( { expiry_status: 'one-time-purchase' } ) } />
		);

		expect( screen.queryByRole( 'link', { name: 'Add payment method' } ) ).not.toBeInTheDocument();
	} );

	test.each( [
		[ 'the full masked card number by default', {}, '**** **** **** 4242' ],
		[ 'only the last four digits when compact', { compact: true }, '**** 4242' ],
	] )( 'a card shows %s', ( _label, props, expected ) => {
		render(
			<PurchasePaymentMethod
				purchase={ makePurchase( {
					is_rechargeable: true,
					might_still_auto_renew: true,
					payment_type: 'credit_card',
					payment_card_id: '1',
					payment_card_type: 'visa',
					payment_details: '4242',
				} ) }
				{ ...props }
			/>
		);

		expect( screen.getByText( expected ) ).toBeVisible();
	} );

	describe( 'a notice', () => {
		test( 'shows beside a card', () => {
			render(
				<PurchasePaymentMethod
					purchase={ makePurchase( {
						is_rechargeable: true,
						might_still_auto_renew: true,
						payment_type: 'credit_card',
						payment_card_id: '1',
						payment_details: '4242',
					} ) }
					notice={ <span>Backup note</span> }
				/>
			);

			expect( screen.getByText( 'Backup note' ) ).toBeVisible();
		} );

		test( 'shows beside the link to add a payment method to a purchase that might renew', () => {
			render(
				<PurchasePaymentMethod
					purchase={ makePurchase( { might_still_auto_renew: true } ) }
					notice={ <span>Backup note</span> }
				/>
			);

			expect( screen.getByText( 'Backup note' ) ).toBeVisible();
		} );

		test( 'is left out where no payment method is shown', () => {
			render(
				<PurchasePaymentMethod
					purchase={ makePurchase( {
						is_rechargeable: true,
						might_still_auto_renew: true,
						payment_type: 'credits',
					} ) }
					notice={ <span>Backup note</span> }
				/>
			);

			expect( screen.queryByText( 'Backup note' ) ).not.toBeInTheDocument();
		} );
	} );
} );
