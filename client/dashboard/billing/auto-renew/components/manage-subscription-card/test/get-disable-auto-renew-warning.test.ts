import { DotcomPlans } from '@automattic/api-core';
import { getDisableAutoRenewWarning } from '../get-disable-auto-renew-warning';
import type { Purchase } from '@automattic/api-core';

function makePurchase( overrides: Partial< Purchase > = {} ): Purchase {
	return {
		is_auto_renew_enabled: true,
		is_delayed_downgrade_pending: true,
		delayed_downgrade_to_product_slug: DotcomPlans.PERSONAL,
		bill_period_days: 365,
		expiry_date: '2027-05-09T12:00:00+00:00',
		...overrides,
	} as Purchase;
}

const translated = () => true;

describe( 'getDisableAutoRenewWarning', () => {
	test( 'returns null when no downgrade is pending', () => {
		expect(
			getDisableAutoRenewWarning(
				makePurchase( { is_delayed_downgrade_pending: false } ),
				'en',
				translated
			)
		).toBeNull();
	} );

	test( 'returns null when auto-renew is already off', () => {
		expect(
			getDisableAutoRenewWarning(
				makePurchase( { is_auto_renew_enabled: false } ),
				'en',
				translated
			)
		).toBeNull();
	} );

	test( 'names the downgrade target and the expiry date', () => {
		expect( getDisableAutoRenewWarning( makePurchase(), 'en', translated ) ).toBe(
			'Turning off auto-renew will cancel your scheduled downgrade to Personal. Your current plan will expire on May 9, 2027 instead.'
		);
	} );

	test( 'falls back to a generic downgrade when the target is unknown', () => {
		expect(
			getDisableAutoRenewWarning(
				makePurchase( { delayed_downgrade_to_product_slug: 'unknown-product' } ),
				'en',
				translated
			)
		).toBe(
			'Turning off auto-renew will cancel your scheduled downgrade. Your current plan will expire on May 9, 2027 instead.'
		);
	} );

	test( 'calls a shorter term a plan change, not a downgrade', () => {
		expect(
			getDisableAutoRenewWarning(
				makePurchase( {
					delayed_downgrade_to_product_slug: DotcomPlans.PREMIUM_MONTHLY,
					delayed_downgrade_bill_period_days: 31,
				} ),
				'en',
				translated
			)
		).toBe(
			'Turning off auto-renew will cancel your scheduled change to Premium (monthly). Your current plan will expire on May 9, 2027 instead.'
		);
	} );

	test( 'leaves out the expiry sentence without an expiry date', () => {
		expect(
			getDisableAutoRenewWarning( makePurchase( { expiry_date: '' } ), 'en', translated )
		).toBe( 'Turning off auto-renew will cancel your scheduled downgrade to Personal.' );
	} );

	test( 'returns null until the warning is translated', () => {
		expect( getDisableAutoRenewWarning( makePurchase(), 'fr', () => false ) ).toBeNull();
	} );

	test( 'leaves out the expiry sentence until it is translated', () => {
		const translatedExceptExpiry = ( single: string ) =>
			single !== 'Your current plan will expire on %s instead.';
		expect( getDisableAutoRenewWarning( makePurchase(), 'en', translatedExceptExpiry ) ).toBe(
			'Turning off auto-renew will cancel your scheduled downgrade to Personal.'
		);
	} );
} );
