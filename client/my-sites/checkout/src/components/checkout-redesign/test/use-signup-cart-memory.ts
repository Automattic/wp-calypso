/**
 * @vitest-environment jsdom
 */
import { getEmptyResponseCart } from '@automattic/shopping-cart';
import { renderHook } from '@testing-library/react';
import { saveDomainSignupCart } from 'calypso/lib/domain-signup-cart';
import { domainProduct, planWithoutDomain } from '../../../test/util';
import { useDomainSignupCartMemory, useSignupCartMemory } from '../use-signup-cart-memory';
import type { ResponseCart, ResponseCartProduct } from '@automattic/shopping-cart';

const cartOf = (
	products: ResponseCartProduct[],
	changes: Partial< ResponseCart > = {}
): ResponseCart => ( { ...getEmptyResponseCart(), products, ...changes } );

const open = ( productAlias = 'personal', isEnabled = true, isUserComingFromLoginForm = false ) =>
	renderHook( () => useSignupCartMemory( { isEnabled, productAlias, isUserComingFromLoginForm } ) )
		.result.current;

let navigationType = 'reload';

describe( 'useSignupCartMemory', () => {
	beforeEach( () => {
		window.sessionStorage.clear();
		navigationType = 'reload';
		Object.defineProperty( window.performance, 'getEntriesByType', {
			configurable: true,
			value: () => [ { type: navigationType } ],
		} );
	} );

	it( 'starts from the address when a link opens checkout again', () => {
		open().rememberCart( cartOf( [ planWithoutDomain ] ) );
		navigationType = 'navigate';
		expect( open().savedCart ).toBeUndefined();
		navigationType = 'back_forward';
		expect( open().savedCart ).toBeDefined();
	} );

	it( 'brings the cart back on the way back from signing in', () => {
		open().rememberCart( cartOf( [ planWithoutDomain, domainProduct ] ) );
		navigationType = 'navigate';
		expect( open( 'personal', true, true ).savedCart?.products ).toHaveLength( 2 );
		expect( open( 'premium', true, true ).savedCart ).toBeUndefined();
	} );

	it( 'brings back the products and the coupon after a refresh', () => {
		const first = open();
		expect( first.savedCart ).toBeUndefined();
		first.rememberCart(
			cartOf( [ planWithoutDomain, { ...domainProduct, volume: 2 } ], {
				coupon: 'SAVE',
				is_coupon_applied: true,
			} )
		);
		const { savedCart } = open();
		expect( savedCart?.products ).toEqual( [
			expect.objectContaining( { product_slug: planWithoutDomain.product_slug } ),
			expect.objectContaining( { meta: domainProduct.meta, volume: 2 } ),
		] );
		expect( savedCart?.coupon ).toBe( 'SAVE' );
	} );

	it.each( [ 'domain_reg', 'dotblog_domain', 'dotcom_domain' ] )(
		'brings back a domain sold as %s',
		( product_slug ) => {
			open().rememberCart(
				cartOf( [
					planWithoutDomain,
					{ ...domainProduct, product_slug, is_domain_registration: true },
				] )
			);
			const products = open().savedCart?.products;
			expect( products ).toHaveLength( 2 );
			expect( products?.[ 1 ] ).toMatchObject( { product_slug, meta: domainProduct.meta } );
			// The cart endpoint gets only what a request product has.
			expect( products?.[ 1 ] ).not.toHaveProperty( 'is_domain_registration' );
		}
	);

	it.each(
		[
			[ domainProduct ],
			[ planWithoutDomain, planWithoutDomain ],
			[ { ...planWithoutDomain, extra: { isGiftPurchase: true } } ],
			[ { ...planWithoutDomain, extra: { purchaseType: 'renewal' } } ],
			[
				planWithoutDomain,
				{ ...domainProduct, product_slug: 'premium_theme', is_domain_registration: false },
			],
		].map( ( products ) => ( { products } ) )
	)( 'ignores an unsupported saved cart and coupon %#', ( { products } ) => {
		window.sessionStorage.setItem(
			'checkout-redesign-signup-cart',
			JSON.stringify( { productAlias: 'personal', products, coupon: 'SAVE' } )
		);
		expect( open().savedCart ).toBeUndefined();
	} );
	it( 'starts over for another plan in the address', () => {
		open( 'personal' ).rememberCart( cartOf( [ planWithoutDomain ] ) );
		expect( open( 'business' ).savedCart ).toBeUndefined();
	} );

	it( 'forgets an emptied cart, and a bought one for good', () => {
		const emptied = open();
		emptied.rememberCart( cartOf( [ planWithoutDomain ] ) );
		emptied.rememberCart( cartOf( [] ) );
		expect( open().savedCart ).toBeUndefined();

		const bought = open();
		bought.rememberCart( cartOf( [ planWithoutDomain ] ) );
		bought.forgetCart();
		bought.rememberCart( cartOf( [ planWithoutDomain ] ) );
		expect( open().savedCart ).toBeUndefined();
	} );

	it( 'neither reads nor saves anywhere else', () => {
		open().rememberCart( cartOf( [ planWithoutDomain ] ) );
		const stored = JSON.stringify( window.sessionStorage );
		const elsewhere = open( 'personal', false );
		expect( elsewhere.savedCart ).toBeUndefined();
		elsewhere.rememberCart( cartOf( [ domainProduct ] ) );
		elsewhere.forgetCart();
		expect( JSON.stringify( window.sessionStorage ) ).toBe( stored );
	} );

	it( 'stores no email addresses, tax details or rejected coupon', () => {
		const cart = cartOf(
			[
				planWithoutDomain,
				{
					...domainProduct,
					product_slug: 'wp_titan_mail_monthly',
					extra: { email_users: [ { email: 'someone@example.com' } ] },
				} as ResponseCartProduct,
			],
			{ coupon: 'NOPE', is_coupon_applied: false }
		);
		cart.tax.location = { country_code: 'US', postal_code: '90210' };
		open().rememberCart( cart );
		expect( JSON.stringify( window.sessionStorage ) ).not.toMatch( /example\.com|90210|NOPE/ );
		expect( open().savedCart?.products ).toHaveLength( 1 );
	} );

	it.each( [
		'not json',
		'null',
		'{"productAlias":"personal","products":[]}',
		'{"productAlias":"personal","products":[{}]}',
		'{"productAlias":"personal","products":[null]}',
	] )( 'ignores a damaged cart: %s', ( stored ) => {
		window.sessionStorage.setItem( 'checkout-redesign-signup-cart', stored );
		expect( open().savedCart ).toBeUndefined();
	} );
} );

describe( 'domain signup cart memory', () => {
	const openDomains = ( isEnabled = true ) =>
		renderHook( () => useDomainSignupCartMemory( isEnabled ) ).result.current;
	it( 'restores the handoff on a first visit, with multiple domain terms and the coupon', () => {
		navigationType = 'navigate';
		const products = [
			{ ...domainProduct, volume: 2 },
			{ ...domainProduct, meta: 'another.com', volume: 3 },
		];
		saveDomainSignupCart( products, 'SALE' );
		expect( openDomains().savedCart ).toMatchObject( {
			products: [
				{ meta: domainProduct.meta, volume: 2 },
				{ meta: 'another.com', volume: 3 },
			],
			coupon: 'SALE',
		} );
	} );
	it( 'neither reads nor saves anywhere else', () => {
		saveDomainSignupCart( [ domainProduct ] );
		const stored = JSON.stringify( window.sessionStorage );
		const elsewhere = openDomains( false );
		expect( elsewhere.savedCart ).toBeUndefined();
		elsewhere.rememberCart( cartOf( [] ) );
		elsewhere.forgetCart();
		expect( JSON.stringify( window.sessionStorage ) ).toBe( stored );
	} );
	it( 'forgets the last removal and prevents a later save from reviving a purchase', () => {
		const memory = openDomains();
		memory.rememberCart( cartOf( [ domainProduct ] ) );
		expect( openDomains().savedCart?.products ).toHaveLength( 1 );
		memory.rememberCart( cartOf( [] ) );
		expect( openDomains().savedCart ).toBeUndefined();
		memory.forgetCart();
		memory.rememberCart( cartOf( [ domainProduct ] ) );
		expect( openDomains().savedCart ).toBeUndefined();
	} );
} );
