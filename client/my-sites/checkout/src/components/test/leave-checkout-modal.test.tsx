/**
 * @vitest-environment jsdom
 */

import {
	createShoppingCartManagerClient,
	getEmptyResponseCart,
	getEmptyResponseCartProduct,
	ShoppingCartProvider,
} from '@automattic/shopping-cart';
import { act, renderHook, waitFor } from '@testing-library/react';
import { type Mock, vi } from 'vitest';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import {
	useCheckoutCartKey,
	useCheckoutSignupFlow,
	useIsGiftCheckout,
} from '../../hooks/use-checkout-host';
import { useCheckoutLeaveModal } from '../leave-checkout-modal';
import type {
	CartKey,
	GetCart,
	RequestCart,
	ResponseCart,
	ResponseCartProduct,
	SetCart,
} from '@automattic/shopping-cart';
import type { ReactNode } from 'react';

const { onLeave } = vi.hoisted( () => ( { onLeave: vi.fn() } ) );

vi.mock( '../../hooks/use-checkout-host', () => ( {
	useCheckoutCartKey: vi.fn(),
	useCheckoutLeave: () => onLeave,
	useCheckoutSignupFlow: vi.fn( () => null ),
	useCheckoutSiteId: () => null,
	useCheckoutSitelessType: () => null,
	useCheckoutUser: () => null,
	useIsGiftCheckout: vi.fn( () => false ),
} ) );

vi.mock( 'calypso/lib/analytics/tracks', () => ( {
	recordTracksEvent: vi.fn(),
} ) );

const NEW_SITE_CART_KEY: CartKey = 1234;

const domainProduct: ResponseCartProduct = {
	...getEmptyResponseCartProduct(),
	product_slug: 'dotcom_domain',
	product_id: 6,
	product_name: 'example.com',
	meta: 'example.com',
	uuid: 'domain-001',
	is_domain_registration: true,
};

const planProduct: ResponseCartProduct = {
	...getEmptyResponseCartProduct(),
	product_slug: 'personal-bundle',
	product_id: 1009,
	product_name: 'WordPress.com Personal',
	uuid: 'plan-001',
};

type FakeCartSeed = ResponseCartProduct[] | Partial< ResponseCart >;

function createFakeCartBackend( initialCarts: Partial< Record< CartKey, FakeCartSeed > > ) {
	const carts = new Map< CartKey, ResponseCart >();
	for ( const [ key, seed ] of Object.entries( initialCarts ) ) {
		const cartKey = ( isNaN( Number( key ) ) ? key : Number( key ) ) as CartKey;
		const overrides: Partial< ResponseCart > = Array.isArray( seed )
			? { products: seed }
			: ( seed ?? {} );
		carts.set( cartKey, {
			...getEmptyResponseCart(),
			cart_key: cartKey,
			products: [],
			...overrides,
		} );
	}

	const setCallsByKey: CartKey[] = [];

	const getCart: GetCart = async ( cartKey ) => {
		const existing = carts.get( cartKey );
		if ( existing ) {
			return existing;
		}
		const emptyCart: ResponseCart = {
			...getEmptyResponseCart(),
			cart_key: cartKey,
			products: [],
		};
		carts.set( cartKey, emptyCart );
		return emptyCart;
	};

	const setCart: SetCart = async ( cartKey, newCart: RequestCart ) => {
		setCallsByKey.push( cartKey );
		const existing = carts.get( cartKey );
		const updated: ResponseCart = {
			...getEmptyResponseCart(),
			cart_key: cartKey,
			gift_details: existing?.gift_details,
			is_gift_purchase: existing?.is_gift_purchase,
			products: newCart.products.map(
				( requested ) =>
					( {
						...getEmptyResponseCartProduct(),
						product_id: requested.product_id,
						product_slug: requested.product_slug,
						meta: requested.meta ?? '',
					} ) as ResponseCartProduct
			),
		};
		carts.set( cartKey, updated );
		return updated;
	};

	return { getCart, setCart, carts, setCallsByKey };
}

function buildWrapper( client: ReturnType< typeof createShoppingCartManagerClient > ) {
	return function Wrapper( { children }: { children: ReactNode } ) {
		return <ShoppingCartProvider managerClient={ client }>{ children }</ShoppingCartProvider>;
	};
}

describe( 'useCheckoutLeaveModal.clearCartAndLeave', () => {
	beforeEach( () => {
		( useCheckoutCartKey as Mock ).mockReset();
		onLeave.mockReset();
		( useCheckoutCartKey as Mock ).mockReturnValue( NEW_SITE_CART_KEY );
	} );

	it( 'flushes every cart-clear request before navigating away', async () => {
		// Reproduces the /start/domain "New site" leftover-cart bug:
		//
		// 1. /start/domain/domain-only adds a domain to the `'no-site'` cart.
		// 2. Picking "New site" creates a fresh site; checkout opens against
		//    that new site's cart with the same domain + a plan.
		// 3. Clicking the masterbar close → "Empty cart" should clear every
		//    cart involved, then redirect back to the signup origin.
		//
		// In production `closeAndLeave` triggers a hard navigation
		// (`window.location.href = ...`) that cancels any in-flight or queued
		// cart-clear POSTs. `replaceProductsInCart` is async — it debounces
		// the POST via `setTimeout` and resolves only after the server
		// confirms. If `clearCartAndLeave` does not await every replace call
		// before invoking `closeAndLeave`, the navigation lands before the
		// POSTs are sent and the leftover products reappear on the signup
		// origin.
		//
		// Assertion captures the cart-clear state at the exact moment
		// the host's `onLeave` is invoked, which is the boundary where navigation
		// would start in production. With the correct implementation, all
		// three carts have been written by that point.

		const { getCart, setCart, carts, setCallsByKey } = createFakeCartBackend( {
			'no-site': [ domainProduct ],
			[ NEW_SITE_CART_KEY ]: [ domainProduct, planProduct ],
		} );
		const client = createShoppingCartManagerClient( { getCart, setCart } );
		const Wrapper = buildWrapper( client );

		let cartsWrittenAtLeaveTime: CartKey[] = [];
		onLeave.mockImplementation( () => {
			cartsWrittenAtLeaveTime = [ ...setCallsByKey ];
		} );

		const { result } = renderHook( () => useCheckoutLeaveModal(), {
			wrapper: Wrapper,
		} );

		// Wait until the active checkout cart has been hydrated so the hook
		// sees a populated cart before acting on it.
		await waitFor( () =>
			expect(
				client.forCartKey( NEW_SITE_CART_KEY ).getState().responseCart.products
			).toHaveLength( 2 )
		);

		await act( async () => {
			await result.current.clearCartAndLeave();
		} );

		expect( onLeave ).toHaveBeenCalledTimes( 1 );
		expect( onLeave ).toHaveBeenCalledWith( { step: undefined, hasClearedCart: true } );

		// Core regression assertion: at the moment we hand control to
		// the host's `onLeave` (i.e. when the production navigation would fire),
		// every cart involved must already have been cleared on the server.
		expect( cartsWrittenAtLeaveTime.sort() ).toEqual(
			[ NEW_SITE_CART_KEY, 'no-site', 'no-user' ].sort()
		);

		expect( carts.get( 'no-site' )?.products ).toHaveLength( 0 );
		expect( carts.get( 'no-user' )?.products ).toHaveLength( 0 );
		expect( carts.get( NEW_SITE_CART_KEY )?.products ).toHaveLength( 0 );
	} );

	it( 'skips the redundant siteless clears when checkout is already on a siteless cart', async () => {
		// When the user is checking out directly against `'no-site'` (no
		// "New site" branch involved), the hook must not re-clear the same
		// cart twice. Only one POST per distinct cart key should fire.
		( useCheckoutCartKey as Mock ).mockReturnValue( 'no-site' );

		const { getCart, setCart, setCallsByKey } = createFakeCartBackend( {
			'no-site': [ domainProduct ],
		} );
		const client = createShoppingCartManagerClient( { getCart, setCart } );
		const Wrapper = buildWrapper( client );

		const { result } = renderHook( () => useCheckoutLeaveModal(), {
			wrapper: Wrapper,
		} );

		await waitFor( () =>
			expect( client.forCartKey( 'no-site' ).getState().responseCart.products ).toHaveLength( 1 )
		);

		await act( async () => {
			await result.current.clearCartAndLeave();
		} );

		expect( onLeave ).toHaveBeenCalledTimes( 1 );

		const noSiteWrites = setCallsByKey.filter( ( key ) => key === 'no-site' );
		expect( noSiteWrites ).toHaveLength( 1 );
		// `'no-user'` is still cleared defensively because it can hold pre-login
		// products that survive the login transition.
		expect( setCallsByKey ).toContain( 'no-user' );
	} );
} );

describe( 'useCheckoutLeaveModal Tracks events', () => {
	beforeEach( () => {
		( useCheckoutCartKey as Mock ).mockReset();
		onLeave.mockReset();
		( recordTracksEvent as Mock ).mockReset();
		( useCheckoutCartKey as Mock ).mockReturnValue( NEW_SITE_CART_KEY );
	} );

	async function renderWithCart(
		products: ResponseCartProduct[],
		backend = createFakeCartBackend( { [ NEW_SITE_CART_KEY ]: products } )
	) {
		const client = createShoppingCartManagerClient( {
			getCart: backend.getCart,
			setCart: backend.setCart,
		} );
		const { result } = renderHook( () => useCheckoutLeaveModal(), {
			wrapper: buildWrapper( client ),
		} );
		await waitFor( () =>
			expect( client.forCartKey( NEW_SITE_CART_KEY ).getState().isLoading ).toBe( false )
		);
		await waitFor( () =>
			expect(
				client.forCartKey( NEW_SITE_CART_KEY ).getState().responseCart.products
			).toHaveLength( products.length )
		);
		return result;
	}

	it( 'records the modal being displayed', async () => {
		const result = await renderWithCart( [ planProduct ] );

		act( () => {
			result.current.clickClose();
		} );

		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_masterbar_checkout_close_modal_displayed'
		);
	} );

	it( 'records the modal being submitted without clearing the cart', async () => {
		const result = await renderWithCart( [ planProduct ] );

		act( () => {
			result.current.clickClose();
		} );
		await act( async () => {
			result.current.closeAndLeave();
		} );

		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_masterbar_checkout_close_modal_submitted',
			{ user_has_cleared_cart: false }
		);
	} );

	it( 'records the modal being submitted after clearing the cart', async () => {
		const result = await renderWithCart( [ planProduct ] );

		await act( async () => {
			await result.current.clearCartAndLeave();
		} );

		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_masterbar_checkout_close_modal_submitted',
			{ user_has_cleared_cart: true }
		);
	} );

	it( 'records a failed cart-clear', async () => {
		const backend = createFakeCartBackend( { [ NEW_SITE_CART_KEY ]: [ planProduct ] } );
		const setCart: SetCart = async ( cartKey, newCart ) => {
			if ( cartKey === 'no-user' ) {
				throw new Error( 'clear failed' );
			}
			return backend.setCart( cartKey, newCart );
		};
		const result = await renderWithCart( [ planProduct ], { ...backend, setCart } );

		await act( async () => {
			await result.current.clearCartAndLeave();
		} );

		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_masterbar_checkout_close_modal_clear_failed',
			{ error: expect.any( String ) }
		);
		expect( onLeave ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'records no modal events when leaving with an empty cart', async () => {
		const result = await renderWithCart( [] );

		await act( async () => {
			result.current.clickClose();
		} );

		expect( onLeave ).toHaveBeenCalledTimes( 1 );
		expect( recordTracksEvent ).toHaveBeenCalledTimes( 1 );
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_masterbar_close_clicked' );
	} );
} );

describe( 'useCheckoutLeaveModal.clickStepBack', () => {
	beforeEach( () => {
		vi.mocked( useCheckoutSignupFlow ).mockReturnValue( null );
		( useCheckoutCartKey as Mock ).mockReset();
		onLeave.mockReset();
		( useCheckoutCartKey as Mock ).mockReturnValue( NEW_SITE_CART_KEY );
	} );

	it( 'leaves directly for the step when the cart is empty', async () => {
		const { getCart, setCart } = createFakeCartBackend( { [ NEW_SITE_CART_KEY ]: [] } );
		const client = createShoppingCartManagerClient( { getCart, setCart } );
		const Wrapper = buildWrapper( client );

		const { result } = renderHook( () => useCheckoutLeaveModal(), {
			wrapper: Wrapper,
		} );
		await waitFor( () =>
			expect( client.forCartKey( NEW_SITE_CART_KEY ).getState().isLoading ).toBe( false )
		);

		await act( async () => {
			result.current.clickStepBack( 'domains' );
		} );

		expect( onLeave ).toHaveBeenCalledWith( { step: 'domains', hasClearedCart: false } );
		expect( result.current.isModalVisible ).toBe( false );
	} );

	it( 'opens the modal when the cart has products, then leaves for the step', async () => {
		const { getCart, setCart } = createFakeCartBackend( {
			[ NEW_SITE_CART_KEY ]: [ domainProduct, planProduct ],
		} );
		const client = createShoppingCartManagerClient( { getCart, setCart } );
		const Wrapper = buildWrapper( client );

		const { result } = renderHook( () => useCheckoutLeaveModal(), {
			wrapper: Wrapper,
		} );

		await waitFor( () =>
			expect(
				client.forCartKey( NEW_SITE_CART_KEY ).getState().responseCart.products
			).toHaveLength( 2 )
		);

		act( () => {
			result.current.clickStepBack( 'domains' );
		} );

		expect( result.current.isModalVisible ).toBe( true );
		expect( onLeave ).not.toHaveBeenCalled();

		await act( async () => {
			result.current.closeAndLeave();
		} );

		expect( onLeave ).toHaveBeenCalledWith( { step: 'domains', hasClearedCart: false } );
	} );

	it( 'leaves a site move for the step without asking, keeping the cart', async () => {
		vi.mocked( useCheckoutSignupFlow ).mockReturnValue( {
			name: 'site-migration',
			isSignup: true,
			steps: null,
			affiliateFlow: null,
		} );
		const { getCart, setCart } = createFakeCartBackend( {
			[ NEW_SITE_CART_KEY ]: [ planProduct ],
		} );
		const client = createShoppingCartManagerClient( { getCart, setCart } );
		const Wrapper = buildWrapper( client );

		const { result } = renderHook( () => useCheckoutLeaveModal(), {
			wrapper: Wrapper,
		} );

		await waitFor( () =>
			expect(
				client.forCartKey( NEW_SITE_CART_KEY ).getState().responseCart.products
			).toHaveLength( 1 )
		);

		act( () => {
			result.current.clickStepBack( 'plans' );
		} );

		expect( result.current.isModalVisible ).toBe( false );
		expect( onLeave ).toHaveBeenCalledWith( { step: 'plans', hasClearedCart: false } );
		expect( client.forCartKey( NEW_SITE_CART_KEY ).getState().responseCart.products ).toHaveLength(
			1
		);
	} );

	it( 'does not leak the step into a later plain close', async () => {
		// Regression: clicking a step opens the modal and stores the step. If
		// the user dismisses that modal (no navigation) and later hits the plain
		// close button, the close must not ask for the stale step from the
		// earlier `clickStepBack`.
		const { getCart, setCart } = createFakeCartBackend( {
			[ NEW_SITE_CART_KEY ]: [ domainProduct, planProduct ],
		} );
		const client = createShoppingCartManagerClient( { getCart, setCart } );
		const Wrapper = buildWrapper( client );

		const { result } = renderHook( () => useCheckoutLeaveModal(), {
			wrapper: Wrapper,
		} );

		await waitFor( () =>
			expect(
				client.forCartKey( NEW_SITE_CART_KEY ).getState().responseCart.products
			).toHaveLength( 2 )
		);

		// Step back to domains opens the modal and records the step.
		act( () => {
			result.current.clickStepBack( 'domains' );
		} );
		expect( result.current.isModalVisible ).toBe( true );

		// User dismisses the modal without confirming (no navigation).
		act( () => {
			result.current.setIsModalVisible( false );
		} );

		// Plain close re-opens the modal; confirming must not ask for the stale
		// domains step.
		act( () => {
			result.current.clickClose();
		} );
		expect( result.current.isModalVisible ).toBe( true );

		await act( async () => {
			result.current.closeAndLeave();
		} );

		// Exactly one leave must fire, without a step. Asserting the call count
		// closes the loophole where an erroneous earlier leave with the stale
		// step would still satisfy a bare `toHaveBeenCalledWith`.
		expect( onLeave ).toHaveBeenCalledTimes( 1 );
		expect( onLeave ).toHaveBeenCalledWith( { step: undefined, hasClearedCart: false } );
	} );
} );

describe( 'useCheckoutLeaveModal gift checkout', () => {
	const GIFT_CART_KEY: CartKey = 'no-site';
	const giftDetails = {
		receiver_blog_id: 123,
		receiver_blog_slug: 'giftedsite.wordpress.com',
		receiver_blog_url: 'giftedsite.wordpress.com',
	};

	beforeEach( () => {
		( useCheckoutCartKey as Mock ).mockReset();
		onLeave.mockReset();
		( useCheckoutCartKey as Mock ).mockReturnValue( GIFT_CART_KEY );
		( useIsGiftCheckout as Mock ).mockReturnValue( true );
	} );

	afterEach( () => {
		( useIsGiftCheckout as Mock ).mockReturnValue( false );
		vi.useRealTimers();
	} );

	async function renderGiftHook( seed: Partial< ResponseCart > ) {
		const { getCart, setCart } = createFakeCartBackend( { [ GIFT_CART_KEY ]: seed } );
		const client = createShoppingCartManagerClient( { getCart, setCart } );
		const Wrapper = buildWrapper( client );
		const rendered = renderHook( () => useCheckoutLeaveModal(), {
			wrapper: Wrapper,
		} );
		await waitFor( () =>
			expect( client.forCartKey( GIFT_CART_KEY ).getState().isLoading ).toBe( false )
		);
		expect( client.forCartKey( GIFT_CART_KEY ).getState().responseCart.gift_details ).toEqual(
			seed.gift_details
		);
		return rendered;
	}

	describe( 'when the cart is still loading', () => {
		/**
		 * Render the hook against a cart whose fetch is held open, so the loading
		 * window can be observed. `resolveCart` completes the fetch with the given
		 * cart contents.
		 */
		function renderGiftHookWithPendingCart() {
			let releaseCart: ( cart: ResponseCart ) => void = () => {};
			const cartPromise = new Promise< ResponseCart >( ( resolve ) => {
				releaseCart = resolve;
			} );
			const client = createShoppingCartManagerClient( {
				getCart: () => cartPromise,
				setCart: async ( cartKey, newCart: RequestCart ) => ( {
					...getEmptyResponseCart(),
					cart_key: cartKey,
					products: newCart.products as ResponseCartProduct[],
				} ),
			} );
			const rendered = renderHook( () => useCheckoutLeaveModal(), {
				wrapper: buildWrapper( client ),
			} );
			expect( client.forCartKey( GIFT_CART_KEY ).getState().isLoading ).toBe( true );

			const resolveCart = async ( seed: Partial< ResponseCart > ) => {
				await act( async () => {
					releaseCart( {
						...getEmptyResponseCart(),
						cart_key: GIFT_CART_KEY,
						products: [],
						...seed,
					} );
					await cartPromise;
				} );
			};
			return { ...rendered, resolveCart };
		}

		it( 'keeps "Back" disabled while the cart is loading', () => {
			const { result } = renderGiftHookWithPendingCart();

			expect( result.current.isLeaveDisabled ).toBe( true );
		} );

		it( 'enables "Back" once the cart arrives', async () => {
			const { result, resolveCart } = renderGiftHookWithPendingCart();

			await resolveCart( { gift_details: giftDetails, is_gift_purchase: true } );
			await waitFor( () => expect( result.current.isLeaveDisabled ).toBe( false ) );

			await act( async () => {
				result.current.clickClose();
			} );

			expect( onLeave ).toHaveBeenCalledTimes( 1 );
		} );
	} );

	describe( 'when the gifted plan has not reached the server yet', () => {
		/**
		 * Reproduce the logged-out gift checkout: a 'no-user' cart never fetches,
		 * so its initial cart resolves locally and empty, and the gifted plan only
		 * exists on the cart once checkout has sent it to the server. `releaseCart`
		 * completes that round-trip.
		 */
		async function renderGiftHookWithPendingProducts() {
			let releaseCart: () => void = () => {};
			let isCartSyncing = false;
			const cartSync = new Promise< void >( ( resolve ) => {
				releaseCart = resolve;
			} );
			const client = createShoppingCartManagerClient( {
				getCart: async () => ( {
					...getEmptyResponseCart(),
					cart_key: GIFT_CART_KEY,
					products: [],
				} ),
				setCart: async ( cartKey ) => {
					isCartSyncing = true;
					await cartSync;
					return {
						...getEmptyResponseCart(),
						cart_key: cartKey,
						products: [ planProduct ],
						gift_details: giftDetails,
						is_gift_purchase: true,
					};
				},
			} );
			const rendered = renderHook( () => useCheckoutLeaveModal(), {
				wrapper: buildWrapper( client ),
			} );
			await waitFor( () =>
				expect( client.forCartKey( GIFT_CART_KEY ).getState().isLoading ).toBe( false )
			);

			// Checkout adds the products named by the URL; the hook lives in the
			// masterbar, which shares the cart but never adds to it itself.
			await act( async () => {
				client
					.forCartKey( GIFT_CART_KEY )
					.actions.addProductsToCart( [
						{ product_slug: planProduct.product_slug, product_id: planProduct.product_id },
					] )
					.catch( () => {} );
			} );

			await waitFor( () => expect( isCartSyncing ).toBe( true ) );

			return {
				...rendered,
				releaseCart: async () => {
					await act( async () => {
						releaseCart();
						await cartSync;
					} );
				},
			};
		}

		it( 'keeps "Back" disabled until the cart comes back with the gift', async () => {
			const { result, releaseCart } = await renderGiftHookWithPendingProducts();

			expect( result.current.isLeaveDisabled ).toBe( true );

			await releaseCart();
			await waitFor( () => expect( result.current.isLeaveDisabled ).toBe( false ) );

			await act( async () => {
				result.current.closeAndLeave();
			} );

			expect( onLeave ).toHaveBeenCalledTimes( 1 );
		} );
	} );

	it( 'keeps "Back" disabled when a settled cart holds a leftover item but no gift yet', async () => {
		// A logged-in gifter's 'no-site' cart can still hold an item from an
		// earlier signup. It settles non-empty and looks answerable, but the
		// gifted site's URL has not arrived, so "Back" must keep waiting.
		const { result } = await renderGiftHook( { products: [ domainProduct ] } );

		expect( result.current.isLeaveDisabled ).toBe( true );
	} );

	it( 'enables "Back" when the cart fails to load so checkout is never a dead end', async () => {
		// The cart retries a failed fetch after a delay before reporting the error.
		vi.useFakeTimers();
		const client = createShoppingCartManagerClient( {
			getCart: async () => {
				throw new Error( 'network down' );
			},
			setCart: async () => {
				throw new Error( 'network down' );
			},
		} );
		const { result } = renderHook( () => useCheckoutLeaveModal(), {
			wrapper: buildWrapper( client ),
		} );

		expect( result.current.isLeaveDisabled ).toBe( true );

		await act( () => vi.runAllTimersAsync() );

		expect( result.current.isLeaveDisabled ).toBe( false );
	} );
} );

describe( 'useCheckoutLeaveModal isLeaveDisabled outside a gift checkout', () => {
	const CART_KEY: CartKey = 'no-site';

	beforeEach( () => {
		( useCheckoutCartKey as Mock ).mockReset();
		( useCheckoutCartKey as Mock ).mockReturnValue( CART_KEY );
		window.history.replaceState( {}, '', '/checkout/mysite.wordpress.com' );
	} );

	afterEach( () => {
		window.history.replaceState( {}, '', '/' );
	} );

	/**
	 * Render the hook against a cart seeded with `initialProducts` whose next
	 * update is held open, so the window while an update is in flight can be
	 * observed. `releaseUpdate` completes that round-trip.
	 */
	async function renderHookWithPendingUpdate( initialProducts: ResponseCartProduct[] ) {
		let releaseUpdate: () => void = () => {};
		const cartSync = new Promise< void >( ( resolve ) => {
			releaseUpdate = resolve;
		} );
		const client = createShoppingCartManagerClient( {
			getCart: async () => ( {
				...getEmptyResponseCart(),
				cart_key: CART_KEY,
				products: initialProducts,
			} ),
			setCart: async ( cartKey, newCart: RequestCart ) => {
				await cartSync;
				return {
					...getEmptyResponseCart(),
					cart_key: cartKey,
					products: newCart.products as ResponseCartProduct[],
				};
			},
		} );
		const rendered = renderHook( () => useCheckoutLeaveModal(), {
			wrapper: buildWrapper( client ),
		} );
		await waitFor( () =>
			expect( client.forCartKey( CART_KEY ).getState().isLoading ).toBe( false )
		);

		await act( async () => {
			client
				.forCartKey( CART_KEY )
				.actions.addProductsToCart( [
					{ product_slug: planProduct.product_slug, product_id: planProduct.product_id },
				] )
				.catch( () => {} );
		} );

		return {
			...rendered,
			releaseUpdate: async () => {
				await act( async () => {
					releaseUpdate();
					await cartSync;
				} );
			},
		};
	}

	it( 'keeps "Back" disabled while an empty cart is still receiving the products from the URL', async () => {
		const { result, releaseUpdate } = await renderHookWithPendingUpdate( [] );

		expect( result.current.isLeaveDisabled ).toBe( true );

		await releaseUpdate();
		await waitFor( () => expect( result.current.isLeaveDisabled ).toBe( false ) );
	} );

	it( 'keeps "Back" enabled while a cart that already holds products is updating', async () => {
		// Applying a coupon or recalculating tax leaves the cart pending, but it
		// still answers the only question "Back" asks here: it holds something,
		// so the save-cart prompt is correct either way.
		const { result, releaseUpdate } = await renderHookWithPendingUpdate( [ planProduct ] );

		expect( result.current.isLeaveDisabled ).toBe( false );

		await releaseUpdate();
	} );
} );
