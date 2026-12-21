// @vitest-environment jsdom

import { getEmptyResponseCartProduct } from '@automattic/shopping-cart';
import { vi } from 'vitest';
import {
	forgetDomainSignupCart,
	hasDomainSignupProducts,
	readDomainSignupCart,
	saveDomainSignupCart,
} from '../';

const domain = {
	...getEmptyResponseCartProduct(),
	product_slug: 'dotblog_domain',
	meta: 'example.blog',
	is_domain_registration: true,
	volume: 2,
	extra: { privacy: true, premium: true },
};

beforeEach( () => window.sessionStorage.clear() );

it( 'preserves multiple domain products, registration options and the coupon', () => {
	saveDomainSignupCart( [ domain, { ...domain, meta: 'another.blog' } ], 'DOMAINSALE' );
	expect( readDomainSignupCart() ).toEqual( {
		products: [
			expect.objectContaining( {
				meta: 'example.blog',
				volume: 2,
				extra: expect.objectContaining( { privacy: true, premium: true } ),
			} ),
			expect.objectContaining( { meta: 'another.blog' } ),
		],
		coupon: 'DOMAINSALE',
	} );
	expect( readDomainSignupCart()?.products[ 0 ] ).not.toHaveProperty( 'is_domain_registration' );
} );

it( 'preserves what the server needs to price a domain bundle', () => {
	const extra = {
		domain_bundle_group_id: 'bundle',
		domain_bundle_role: 'primary' as const,
		expected_bundle_size: '2',
	};
	saveDomainSignupCart( [
		{ ...domain, extra },
		{ ...domain, meta: 'example.com', extra: { ...extra, domain_bundle_role: 'companion' } },
	] );
	expect( readDomainSignupCart()?.products.map( ( product ) => product.extra ) ).toEqual( [
		extra,
		{ ...extra, domain_bundle_role: 'companion' },
	] );
} );

it.each(
	[
		[],
		[ { ...domain, is_domain_registration: false, product_slug: 'domain_transfer' } ],
		[ { ...domain, is_renewal: true } ],
		[ { ...domain, is_gift_purchase: true } ],
		[ { ...domain, volume: 100 } ],
		[ { ...domain, extra: { purchaseType: 'renewal' as const } } ],
	].map( ( products ) => [ products ] )
)( 'rejects unsupported carts %j', ( products ) => {
	expect( hasDomainSignupProducts( products ) ).toBe( false );
} );

it( 'says whether the cart was saved', () => {
	expect( saveDomainSignupCart( [ domain ] ) ).toBe( true );
	expect( saveDomainSignupCart( [] ) ).toBe( false );
	const setItem = vi.spyOn( Storage.prototype, 'setItem' ).mockImplementation( () => {
		throw new DOMException( 'Full', 'QuotaExceededError' );
	} );
	expect( saveDomainSignupCart( [ domain ] ) ).toBe( false );
	setItem.mockRestore();
} );

it( 'forgets picks when the cart is emptied or the purchase finishes', () => {
	saveDomainSignupCart( [ domain ] );
	saveDomainSignupCart( [] );
	expect( readDomainSignupCart() ).toBeUndefined();
	saveDomainSignupCart( [ domain ] );
	forgetDomainSignupCart();
	expect( readDomainSignupCart() ).toBeUndefined();
} );

it( 'ignores unrelated legacy carts and damaged saved data', () => {
	window.localStorage.setItem( 'shoppingCart', JSON.stringify( [ domain ] ) );
	expect( readDomainSignupCart() ).toBeUndefined();
	window.sessionStorage.setItem( 'checkout-domain-signup-cart', '{' );
	expect( readDomainSignupCart() ).toBeUndefined();
	window.localStorage.removeItem( 'shoppingCart' );
} );
