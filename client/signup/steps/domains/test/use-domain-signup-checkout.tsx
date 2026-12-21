/**
 * @vitest-environment jsdom
 */
import { browserLocation } from '@automattic/calypso-url';
import { createShoppingCartManagerClient, getEmptyResponseCart } from '@automattic/shopping-cart';
import { act, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { readDomainSignupCart, saveDomainSignupCart } from 'calypso/lib/domain-signup-cart';
import {
	domainProduct,
	domainTransferProduct,
	mockSetCartEndpointWith,
} from 'calypso/my-sites/checkout/src/test/util';
import {
	getSignupCompleteFlowName,
	persistSignupDestination,
	retrieveSignupDestination,
} from 'calypso/signup/storageUtils';
import { renderHookWithProvider } from 'calypso/test-helpers/testing-library';
import { useDomainSignupCheckout } from '../use-domain-signup-checkout';
import type { ResponseCartProduct, ShoppingCartManagerClient } from '@automattic/shopping-cart';

const client = vi.hoisted( () => ( { current: undefined as unknown } ) );

vi.mock( 'calypso/my-sites/checkout/cart-manager-client', () => ( {
	cartManagerClient: {
		forCartKey: ( cartKey: 'no-site' | 'no-user' ) =>
			( client.current as ShoppingCartManagerClient ).forCartKey( cartKey ),
	},
} ) );

const blogDomain = {
	...domainProduct,
	uuid: 'blog',
	meta: 'example.blog',
	product_slug: 'dotblog_domain',
	extra: { premium: true, privacy: true },
};
const domains = [ { ...domainProduct, uuid: 'cash' }, blogDomain ];

const setCart = vi.fn();
const assign = vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => undefined );

function startWithCart( products: ResponseCartProduct[] = [] ) {
	const respond = mockSetCartEndpointWith( { currency: 'USD', locale: 'en' } );
	setCart.mockImplementation( async ( cartKey, cart ) => {
		const response = await respond( cartKey, cart );
		return {
			...response,
			cart_key: cartKey,
			is_coupon_applied: !! cart.coupon,
			products: cart.products.map( ( product: ResponseCartProduct ) => ( {
				...domainProduct,
				...product,
				cart_item_id: product.meta,
			} ) ),
		};
	} );
	client.current = createShoppingCartManagerClient( {
		getCart: async () => ( { ...getEmptyResponseCart(), products } ),
		setCart,
	} );
	return client.current as ShoppingCartManagerClient;
}

const options = {
	isEnabled: true,
	isLoggedIn: false,
	flowName: 'domain',
	stepName: 'domain-only',
	locale: '',
	query: 'example',
};

const open = async (
	changes: Partial< typeof options & { coupon: string; referrer: string } > = {}
) => {
	const { result } = renderHookWithProvider( () =>
		useDomainSignupCheckout( { ...options, ...changes } )
	);
	if ( changes.isEnabled !== false && ! changes.isLoggedIn ) {
		const manager = ( client.current as ShoppingCartManagerClient ).forCartKey( 'no-user' );
		await waitFor( () => expect( manager.getState().isPendingUpdate ).toBe( false ) );
	}
	await act( async () => {} );
	return result.current;
};

const getOpenedUrl = () =>
	new URL( assign.mock.calls[ 0 ][ 0 ] as string, 'https://wordpress.com' );

describe( 'useDomainSignupCheckout', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		window.sessionStorage.clear();
		startWithCart();
	} );

	it( 'takes every picked domain to single-page signup', async () => {
		const openCheckout = await open( { coupon: 'SAVE', referrer: 'domains-lp' } );

		expect( openCheckout( domains ) ).toBe( true );

		const url = getOpenedUrl();
		expect( url.pathname ).toBe( '/checkout/no-site' );
		expect( Object.fromEntries( url.searchParams ) ).toMatchObject( {
			isDomainOnly: '1',
			checkout_redesign: 'signup',
			coupon: 'SAVE',
			ref: 'domains-lp',
		} );
		expect( readDomainSignupCart()?.products ).toEqual( [
			expect.objectContaining( { meta: 'foo.cash' } ),
			expect.objectContaining( {
				meta: 'example.blog',
				product_slug: 'dotblog_domain',
				extra: expect.objectContaining( { premium: true, privacy: true } ),
			} ),
		] );
	} );

	it( 'takes a domain bundle there too', async () => {
		const openCheckout = await open();
		const extra = { domain_bundle_group_id: 'group' };

		expect( openCheckout( domains.map( ( product ) => ( { ...product, extra } ) ) ) ).toBe( true );
		expect( assign ).toHaveBeenCalledTimes( 1 );
		expect( readDomainSignupCart()?.products ).toEqual( [
			expect.objectContaining( { extra } ),
			expect.objectContaining( { extra } ),
		] );
	} );

	it( 'sends leaving checkout back to the same search', async () => {
		( await open( { locale: 'fr' } ) )( domains );

		const url = getOpenedUrl();
		expect( url.pathname ).toBe( '/checkout/no-site/fr' );
		const backUrl = new URL( url.searchParams.get( 'checkoutBackUrl' ) ?? '' );
		expect( backUrl.origin ).toBe( window.location.origin );
		expect( backUrl.pathname ).toBe( '/start/domain/domain-only/fr' );
		expect( Object.fromEntries( backUrl.searchParams ) ).toEqual( {
			new: 'example',
			search: 'yes',
			skippedCheckout: '1',
		} );
	} );

	it( 'forgets where an earlier signup was going', async () => {
		persistSignupDestination( '/setup/onboarding/other' );

		( await open() )( domains );

		expect( retrieveSignupDestination() ).toBeFalsy();
		expect( getSignupCompleteFlowName() ).toBe( 'domain' );
	} );

	it( 'leaves signed-in buyers to the usual checkout, with no older picks to bring back', async () => {
		saveDomainSignupCart( domains );
		const openCheckout = await open( { isLoggedIn: true } );

		expect( openCheckout( domains ) ).toBe( false );
		expect( assign ).not.toHaveBeenCalled();
		expect( setCart ).not.toHaveBeenCalled();
		expect( readDomainSignupCart() ).toBeUndefined();
	} );

	it.each( [
		[ 'a transfer', { product_slug: 'domain_transfer', is_domain_registration: false } ],
		[ 'a domain move', { product_slug: 'domain_move_internal', is_domain_registration: false } ],
	] )( 'leaves %s to the usual checkout', async ( _, changes ) => {
		const openCheckout = await open();

		expect( openCheckout( [ domainProduct, { ...blogDomain, ...changes } ] ) ).toBe( false );
		expect( assign ).not.toHaveBeenCalled();
		expect( readDomainSignupCart() ).toBeUndefined();
	} );

	it( 'leaves buyers to the usual checkout when the browser won’t store their picks', async () => {
		const openCheckout = await open();
		const setItem = vi.spyOn( Storage.prototype, 'setItem' ).mockImplementation( () => {
			throw new DOMException( 'Full', 'QuotaExceededError' );
		} );

		expect( openCheckout( domains ) ).toBe( false );
		setItem.mockRestore();
		expect( assign ).not.toHaveBeenCalled();
	} );

	it( 'does nothing when it’s off', async () => {
		saveDomainSignupCart( domains );
		const openCheckout = await open( { isEnabled: false } );

		expect( openCheckout( domains ) ).toBe( false );
		expect( assign ).not.toHaveBeenCalled();
		expect( setCart ).not.toHaveBeenCalled();
	} );

	it( 'brings a signed-out buyer’s picks and coupon back', async () => {
		saveDomainSignupCart( domains, 'SAVE' );
		const manager = startWithCart().forCartKey( 'no-user' );

		await open();

		await waitFor( () => expect( manager.getState().responseCart.coupon ).toBe( 'SAVE' ) );
		expect( manager.getState().responseCart.products.map( ( { meta } ) => meta ) ).toEqual( [
			'foo.cash',
			'example.blog',
		] );
		expect( readDomainSignupCart()?.coupon ).toBe( 'SAVE' );
		expect( setCart ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'keeps the saved picks in step with the cart', async () => {
		saveDomainSignupCart( domains );
		const manager = startWithCart().forCartKey( 'no-user' );
		await open();
		await waitFor( () => expect( manager.getState().responseCart.products ).toHaveLength( 2 ) );
		await act( async () => {} );

		const remove = ( domain: string ) =>
			act( async () => {
				const { products } = manager.getState().responseCart;
				const product = products.find( ( { meta } ) => meta === domain );
				await manager.actions.removeProductFromCart( product?.uuid ?? '' );
			} );

		await remove( 'example.blog' );
		expect( readDomainSignupCart()?.products.map( ( { meta } ) => meta ) ).toEqual( [
			'foo.cash',
		] );

		await remove( 'foo.cash' );
		expect( readDomainSignupCart() ).toBeUndefined();
	} );

	it( 'keeps an existing transfer instead of restoring saved registrations', async () => {
		saveDomainSignupCart( domains );
		const manager = startWithCart().forCartKey( 'no-user' );
		await manager.fetchInitialCart();
		setCart.mockResolvedValueOnce( {
			...getEmptyResponseCart(),
			products: [ domainTransferProduct ],
		} );
		await manager.actions.addProductsToCart( [ domainTransferProduct ] );
		setCart.mockClear();

		await open();

		expect( setCart ).not.toHaveBeenCalled();
		expect( manager.getState().responseCart.products ).toMatchObject( [
			{ product_slug: 'domain_transfer' },
		] );
	} );

	it( 'restores nothing when there is nothing saved', async () => {
		await open();

		expect( setCart ).not.toHaveBeenCalled();
	} );
} );
