/**
 * @vitest-environment jsdom
 */
import {
	getCheckoutUrl,
	getSiteLaunchCheckoutUrl,
	getTermProductId,
	RECEIPT_ID_PLACEHOLDER,
} from '../utils/checkout-url';
import type { AgencyProduct } from '@automattic/api-core';

const wpcomPlan = {
	slug: 'wpcom-hosting-business',
	product_id: 1008,
	monthly_product_id: 1009,
	yearly_product_id: 1008,
	monthly_alternative_product_id: 1011,
	yearly_alternative_product_id: 1010,
	family_slug: 'wpcom-hosting',
} as AgencyProduct;

const backup = {
	slug: 'jetpack-backup-t1',
	product_id: 2112,
	monthly_product_id: 2112,
	yearly_product_id: 2113,
	alternative_product_id: 2010,
	family_slug: 'jetpack-backup',
} as AgencyProduct;

const pressable = {
	slug: 'pressable-wp-1',
	product_id: 3001,
	family_slug: 'pressable-hosting',
} as AgencyProduct;

const lines = [
	{ product: wpcomPlan, quantity: 3 },
	{ product: backup, quantity: 1 },
];

describe( 'getCheckoutUrl', () => {
	beforeEach( () => {
		window.history.replaceState( {}, '', '/products?category=jetpack#cart' );
	} );

	test( 'sends a regular cart to the agency checkout on the dashboard with every line and the term', () => {
		const url = new URL( getCheckoutUrl( lines, { term: 'yearly' } ) );
		expect( url.origin ).toBe( window.location.origin );
		expect( url.pathname ).toBe( '/checkout/agency/purchase' );
		expect( url.searchParams.get( 'products' ) ).toBe(
			'wpcom-hosting-business:3,jetpack-backup-t1:1'
		);
		expect( url.searchParams.get( 'term' ) ).toBe( 'yearly' );
	} );

	test( 'names the site a PHP memory add-on applies to', () => {
		const memoryAddon = {
			slug: 'pressable-addon-php-memory-512',
			product_id: 4001,
			family_slug: 'pressable-addon',
		} as AgencyProduct;
		const url = new URL(
			getCheckoutUrl(
				[
					{ product: memoryAddon, quantity: 1, siteDomain: 'one.example.com' },
					{ product: backup, quantity: 1 },
				],
				{ term: 'yearly' }
			)
		);
		expect( url.searchParams.get( 'products' ) ).toBe(
			'pressable-addon-php-memory-512:1:one.example.com,jetpack-backup-t1:1'
		);
	} );

	test( 'leaves the agency and the billing products out of the link', () => {
		const url = new URL( getCheckoutUrl( lines, { term: 'monthly' } ) );
		expect( url.searchParams.has( 'agency_id' ) ).toBe( false );
		expect( url.search ).not.toMatch( /1010|1011|2010/ );
	} );

	test( 'returns to Purchases with the receipt marker after payment', () => {
		const url = new URL( getCheckoutUrl( lines, { term: 'yearly' } ) );
		expect( url.searchParams.get( 'redirect_to' ) ).toBe(
			`${ window.location.origin }/purchases?receipt_id=${ RECEIPT_ID_PLACEHOLDER }`
		);
	} );

	test( 'returns to the WordPress.com licenses waiting for a site when the cart holds only WordPress.com plans', () => {
		const url = new URL(
			getCheckoutUrl( [ { product: wpcomPlan, quantity: 3 } ], { term: 'yearly' } )
		);
		expect( url.searchParams.get( 'redirect_to' ) ).toBe(
			`${ window.location.origin }/purchases?status=unassigned&search=WordPress.com&receipt_id=${ RECEIPT_ID_PLACEHOLDER }`
		);
	} );

	test( 'returns to every purchase when a WordPress.com plan is bought alongside other products', () => {
		const url = new URL( getCheckoutUrl( lines, { term: 'yearly' } ) );
		expect( url.searchParams.get( 'redirect_to' ) ).toBe(
			`${ window.location.origin }/purchases?receipt_id=${ RECEIPT_ID_PLACEHOLDER }`
		);
	} );

	test( 'keeps the referral cart marker on a WordPress.com-only return', () => {
		const url = new URL(
			getCheckoutUrl( [ { product: wpcomPlan, quantity: 1 } ], {
				term: 'yearly',
				cart: 'referral',
			} )
		);
		expect( url.searchParams.get( 'redirect_to' ) ).toBe(
			`${ window.location.origin }/purchases?status=unassigned&search=WordPress.com&cart=referral&receipt_id=${ RECEIPT_ID_PLACEHOLDER }`
		);
	} );

	test( 'comes back to the current page with the cart open on Back', () => {
		const url = new URL( getCheckoutUrl( lines, { term: 'yearly' } ) );
		expect( url.searchParams.get( 'cancel_to' ) ).toBe(
			`${ window.location.origin }/products?category=jetpack#cart`
		);
	} );
} );

describe( 'getTermProductId', () => {
	test( 'picks the product of the chosen term, falling back to the base product', () => {
		expect( getTermProductId( wpcomPlan, 'monthly' ) ).toBe( 1009 );
		expect( getTermProductId( wpcomPlan, 'yearly' ) ).toBe( 1008 );
		expect( getTermProductId( pressable, 'monthly' ) ).toBe( 3001 );
	} );
} );

describe( 'getSiteLaunchCheckoutUrl', () => {
	beforeEach( () => {
		window.history.replaceState( {}, '', '/sites/example.wordpress.com/settings/site-visibility' );
	} );

	test( 'opens the agency checkout for the site and the WordPress.com plan, returning to the site', () => {
		const url = new URL( getSiteLaunchCheckoutUrl( 'example.wordpress.com' ) );
		expect( url.origin ).toBe( window.location.origin );
		expect( url.pathname ).toBe(
			'/checkout/agency/purchase/example.wordpress.com/wpcom-hosting-business'
		);
		expect( url.searchParams.get( 'redirect_to' ) ).toBe(
			`${ window.location.origin }/sites/example.wordpress.com`
		);
		expect( url.searchParams.get( 'cancel_to' ) ).toBe(
			`${ window.location.origin }/sites/example.wordpress.com/settings/site-visibility`
		);
	} );
} );
