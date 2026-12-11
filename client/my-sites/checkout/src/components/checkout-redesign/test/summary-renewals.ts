import { getEmptyResponseCartProduct } from '@automattic/shopping-cart';
import { getRenewals } from '../summary-renewals';

const today = new Date( 2026, 10, 30 );

describe( 'getRenewals', () => {
	it( 'renews each item at the end of its term, at its price before discounts', () => {
		const plan = {
			...getEmptyResponseCartProduct(),
			product_slug: 'personal-bundle',
			product_name: 'WordPress.com Personal',
			months_per_bill_period: 12,
			volume: 1,
			item_original_cost_integer: 4800,
			item_subtotal_integer: 4800,
		};
		const [ renewal ] = getRenewals( [ plan ], today );
		expect( renewal.name ).toBe( 'WordPress.com Personal' );
		expect( renewal.amount ).toBe( 4800 );
		expect( renewal.date ).toEqual( new Date( 2027, 10, 30 ) );
	} );

	it( 'adds the item’s tax rate once the tax is known', () => {
		const plan = {
			...getEmptyResponseCartProduct(),
			product_slug: 'personal-bundle',
			product_name: 'WordPress.com Personal',
			months_per_bill_period: 12,
			volume: 1,
			item_original_cost_integer: 4800,
			item_subtotal_integer: 4800,
			item_tax_rate: 0.0625,
		};
		expect( getRenewals( [ plan ], today )[ 0 ].amount ).toBe( 4800 );
		expect( getRenewals( [ plan ], today, true )[ 0 ].amount ).toBe( 5100 );
	} );

	it( 'names a domain by its name and counts its years', () => {
		const domain = {
			...getEmptyResponseCartProduct(),
			product_slug: 'domain_reg',
			is_domain_registration: true,
			meta: 'example.com',
			months_per_bill_period: 12,
			volume: 2,
			item_original_cost_integer: 1300,
		};
		const [ renewal ] = getRenewals( [ domain ], today );
		expect( renewal.name ).toBe( 'example.com' );
		expect( renewal.date ).toEqual( new Date( 2028, 10, 30 ) );
	} );

	it( 'leaves out one-time and free items', () => {
		const oneTime = { ...getEmptyResponseCartProduct(), months_per_bill_period: null };
		const free = {
			...getEmptyResponseCartProduct(),
			months_per_bill_period: 12,
			item_original_cost_integer: 0,
		};
		expect( getRenewals( [ oneTime, free ], today ) ).toEqual( [] );
	} );

	it( 'leaves out one-time items, gifts and the 100-Year plan, which don’t renew', () => {
		const base = {
			...getEmptyResponseCartProduct(),
			months_per_bill_period: 12,
			item_original_cost_integer: 4800,
		};
		expect(
			getRenewals(
				[
					{ ...base, is_one_time_purchase: true },
					{ ...base, is_gift_purchase: true },
					{
						...base,
						product_slug: 'wp_com_hundred_year_bundle_centennially',
						months_per_bill_period: 1200,
					},
				],
				today
			)
		).toEqual( [] );
	} );

	it( 'renews a renewal from the date it now runs to, not from today', () => {
		const renewal = {
			...getEmptyResponseCartProduct(),
			product_name: 'WordPress.com Personal',
			is_renewal: true,
			is_renewal_and_will_auto_renew: true,
			months_per_bill_period: 12,
			item_original_cost_integer: 4800,
			subscription_post_purchase_expiry_date: '2027-03-15T00:00:00',
		};
		const [ next ] = getRenewals( [ renewal ], today );
		expect( next.date ).toEqual( new Date( '2027-03-15T00:00:00' ) );
	} );

	it( 'promises no next charge for a renewal with auto-renew off', () => {
		const renewal = {
			...getEmptyResponseCartProduct(),
			is_renewal: true,
			is_renewal_and_will_auto_renew: false,
			months_per_bill_period: 12,
			item_original_cost_integer: 4800,
		};
		expect( getRenewals( [ renewal ], today ) ).toEqual( [] );
	} );

	it( 'counts a renewal without its new end date from its current one, not from today', () => {
		const renewal = {
			...getEmptyResponseCartProduct(),
			is_renewal: true,
			is_renewal_and_will_auto_renew: true,
			months_per_bill_period: 12,
			volume: 2,
			item_original_cost_integer: 1300,
			subscription_current_expiry_date: '2027-06-01T00:00:00',
		};
		const [ next ] = getRenewals( [ renewal ], today );
		expect( next.date ).toEqual( new Date( '2029-06-01T00:00:00' ) );
	} );
} );
