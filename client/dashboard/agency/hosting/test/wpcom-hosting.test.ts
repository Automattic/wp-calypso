import { disable, enable } from '@automattic/calypso-config';
import { countOwnedWpcomSites, getWpcomPlans } from '../utils/wpcom-hosting';
import type { AgencyProduct, JetpackLicense } from '@automattic/api-core';

const product = (
	slug: string,
	family_slug = 'wpcom-hosting',
	product_id = 1
): AgencyProduct => ( {
	name: slug,
	slug,
	product_id,
	currency: 'USD',
	family_slug,
} );

const personal = product( 'wpcom-hosting-personal', 'wpcom-hosting', 3350 );
const premium = product( 'wpcom-hosting-premium', 'wpcom-hosting', 3352 );
const business = {
	...product( 'wpcom-hosting-business', 'wpcom-hosting', 3300 ),
	yearly_product_id: 3300,
	monthly_product_id: 3301,
};
const commerce = product( 'wpcom-hosting-commerce' );

const license = ( overrides: Partial< JetpackLicense > ): JetpackLicense => ( {
	license_id: 1,
	license_key: 'wpcom-hosting-business_abc',
	product_id: 3300,
	product: 'WordPress.com Site',
	user_id: null,
	username: null,
	blog_id: null,
	siteurl: null,
	has_downloads: false,
	issued_at: '2026-01-01 00:00:00',
	attached_at: null,
	revoked_at: null,
	owner_type: 'jetpack_partner_key',
	quantity: null,
	parent_license_id: null,
	meta: null,
	referral: null,
	...overrides,
} );

describe( 'getWpcomPlans', () => {
	afterEach( () => {
		disable( 'a4a/wpcom-plan-choice' );
	} );

	test( 'sells Business only while the plan choice is off', () => {
		disable( 'a4a/wpcom-plan-choice' );
		expect( getWpcomPlans( [ personal, premium, business ] ) ).toEqual( [ business ] );
	} );

	describe( 'with the plan choice on', () => {
		beforeEach( () => {
			enable( 'a4a/wpcom-plan-choice' );
		} );

		test( 'lists the plans the Hosting page sells, cheapest first', () => {
			expect( getWpcomPlans( [ business, commerce, premium, personal ] ) ).toEqual( [
				personal,
				premium,
				business,
			] );
		} );

		test( 'leaves out the plans the products API does not return', () => {
			expect( getWpcomPlans( [ business ] ) ).toEqual( [ business ] );
		} );

		test( 'only takes WordPress.com hosting products', () => {
			expect(
				getWpcomPlans( [ product( 'wpcom-hosting-personal', 'pressable-hosting' ), business ] )
			).toEqual( [ business ] );
		} );
	} );
} );

describe( 'countOwnedWpcomSites', () => {
	test( 'counts the Business sites the agency pays for, on either term', () => {
		expect(
			countOwnedWpcomSites(
				[
					license( { product_id: 3300 } ),
					license( { product_id: 3301 } ),
					license( { license_key: 'wpcom-hosting-personal_abc', product_id: 3350 } ),
					license( { license_key: 'wpcom-hosting-premium_abc', product_id: 3352 } ),
				],
				business
			)
		).toBe( 2 );
	} );

	test( 'leaves out referred sites and development sites', () => {
		expect(
			countOwnedWpcomSites(
				[
					license( {} ),
					license( { referral: { id: 1 } as JetpackLicense[ 'referral' ] } ),
					license( { meta: { a4a_is_dev_site: '1' } as JetpackLicense[ 'meta' ] } ),
				],
				business
			)
		).toBe( 1 );
	} );

	test( 'counts nothing without the Business plan', () => {
		expect( countOwnedWpcomSites( [ license( {} ) ], undefined ) ).toBe( 0 );
	} );
} );
