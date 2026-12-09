import { logToLogstash } from '@automattic/api-core';
import { Visibility } from '@automattic/data-stores';
import {
	CartActionConnectionError,
	CartActionResponseError,
	createShoppingCartManagerClient,
} from '@automattic/shopping-cart';
import { type Mock, vi } from 'vitest';
import wpcom from 'calypso/lib/wp'; // eslint-disable-line no-restricted-imports
import { addProductsToCart, createSite, getNewSiteParams, replaceProductsInCart } from '..';
import { HOSTING_LP_FLOW, ONBOARDING_FLOW } from '../../utils/flows';
import wpcomRequest from '../../wpcom-request';

const mockCartActions = vi.hoisted( () => ( {
	addProductsToCart: vi.fn(),
	replaceProductsInCart: vi.fn(),
} ) );
const mockGetCartState = vi.hoisted( () => vi.fn() );
const mockGetServerCart = vi.hoisted( () => vi.fn() );
const mockCreateCartManagerClient = vi.hoisted( () => vi.fn() );
const mockGetCartKeyForSiteSlug = vi.hoisted( () => vi.fn( async () => 123 ) );
const mockForCartKey = vi.hoisted( () =>
	vi.fn( () => ( { actions: mockCartActions, getState: mockGetCartState } ) )
);

vi.mock( '@automattic/api-core', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@automattic/api-core' ) >() ),
	logToLogstash: vi.fn( async () => {} ),
} ) );
vi.mock( 'calypso/lib/wp', () => ( { default: { req: { post: vi.fn() } } } ) );
vi.mock( '../../wpcom-request', () => ( { default: vi.fn() } ) );
vi.mock( '../create-cart-manager-client', () => ( {
	wpcomGetCart: mockGetServerCart,
	createCartManagerClient: mockCreateCartManagerClient,
} ) );
vi.mock( '@automattic/calypso-config', () => {
	const config = ( key: string ) => `config:${ key }`;
	config.isEnabled = () => false;
	return { __esModule: true, default: config, isEnabled: config.isEnabled };
} );

// The account this flow just created is signed in by a bearer token the shared wpcom client
// carries. A bare proxy request has no token and is authenticated by a JWT bound to the browser's
// login cookie instead, which any login, logout or second signup in the browser invalidates. So
// site creation must go through the shared client, as the other site-creation paths do.
describe( 'createSite', () => {
	afterEach( () => vi.clearAllMocks() );

	test( 'posts /sites/new through the shared wpcom client, not the bare proxy', async () => {
		( wpcom.req.post as Mock ).mockResolvedValue( {
			success: true,
			blog_details: { url: 'https://example.wordpress.com', blogid: 123 },
		} );

		const result = await createSite(
			'onboarding',
			'pub/twentytwentyfour',
			Visibility.Private,
			'Example',
			'#113AF5',
			false,
			null,
			'example'
		);

		expect( wpcomRequest ).not.toHaveBeenCalled();
		expect( wpcom.req.post ).toHaveBeenCalledWith(
			{ path: '/sites/new', apiVersion: '1.1' },
			{},
			expect.objectContaining( {
				blog_name: 'example',
				client_id: 'config:wpcom_signup_id',
				client_secret: 'config:wpcom_signup_key',
			} )
		);
		expect( result ).toEqual( {
			siteId: 123,
			siteSlug: 'example.wordpress.com',
			domainItem: undefined,
		} );
	} );
} );

describe( 'cart helpers', () => {
	const cartItems = [ { product_slug: 'personal-bundle' } ];
	const cartError = Object.assign( new Error( 'That product cannot be added.' ), {
		code: 'invalid-product',
	} );

	beforeEach( () => {
		mockCreateCartManagerClient.mockImplementation( () => ( {
			getCartKeyForSiteSlug: mockGetCartKeyForSiteSlug,
			forCartKey: mockForCartKey,
		} ) );
		mockCartActions.addProductsToCart.mockRejectedValue( cartError );
		mockCartActions.replaceProductsInCart.mockRejectedValue( cartError );
	} );

	afterEach( () => {
		vi.clearAllMocks();
		mockGetCartState.mockReset();
	} );

	// The cart holds every requested item, so only the error type can make the helper reject.
	function cartHoldsRequestedItems() {
		mockGetCartState.mockReturnValue( {
			responseCart: { products: [ { product_slug: 'personal-bundle', meta: '' } ] },
		} );
	}

	test( 'addProductsToCart rejects with an error that is not a cart action error, even when the cart holds every requested item', async () => {
		cartHoldsRequestedItems();

		await expect(
			addProductsToCart( 'example.wordpress.com', 'domain', cartItems, { throwOnError: true } )
		).rejects.toBe( cartError );
	} );

	test( 'addProductsToCart resolves when the cart rejects and no options are passed', async () => {
		await expect(
			addProductsToCart( 'example.wordpress.com', 'domain', cartItems )
		).resolves.toBeUndefined();
		expect( mockCartActions.addProductsToCart ).toHaveBeenCalled();
	} );

	test( 'replaceProductsInCart rejects with an error that is not a cart action error, even when the cart holds every requested item', async () => {
		cartHoldsRequestedItems();

		await expect(
			replaceProductsInCart( 'example.wordpress.com', cartItems, { throwOnError: true } )
		).rejects.toBe( cartError );
	} );

	test( 'replaceProductsInCart resolves when the cart rejects and no options are passed', async () => {
		await expect(
			replaceProductsInCart( 'example.wordpress.com', cartItems )
		).resolves.toBeUndefined();
		expect( mockCartActions.replaceProductsInCart ).toHaveBeenCalled();
	} );

	test( 'addProductsToCart rejects without adding when the cart key lookup fails and throwOnError is passed', async () => {
		const lookupError = new Error( 'request timed out' );
		mockGetCartKeyForSiteSlug.mockRejectedValueOnce( lookupError );

		await expect(
			addProductsToCart( 'example.wordpress.com', 'domain', cartItems, { throwOnError: true } )
		).rejects.toBe( lookupError );
		expect( mockForCartKey ).not.toHaveBeenCalled();
	} );

	test( 'replaceProductsInCart resolves without replacing when the cart key lookup fails and no options are passed', async () => {
		mockGetCartKeyForSiteSlug.mockRejectedValueOnce( new Error( 'request timed out' ) );

		await expect(
			replaceProductsInCart( 'example.wordpress.com', cartItems )
		).resolves.toBeUndefined();
		expect( mockForCartKey ).not.toHaveBeenCalled();
	} );

	test( 'logs a failed cart key lookup apart from checkout fatal errors', async () => {
		mockGetCartKeyForSiteSlug.mockRejectedValueOnce( new Error( 'request timed out' ) );

		await addProductsToCart( 'example.wordpress.com', 'domain', cartItems );

		expect( logToLogstash ).toHaveBeenCalledWith(
			expect.objectContaining( {
				feature: 'calypso_client',
				message: 'calypso_cart_key_lookup_error',
				tags: [ 'cart-key-lookup' ],
				extra: expect.objectContaining( {
					type: 'cart_key_lookup_error',
					message: 'request timed out',
					site_slug: 'example.wordpress.com',
				} ),
			} )
		);
	} );

	// The cart manager retries a failed cart fetch twice before it rejects the add. The flow's retry
	// runs on the same page and must still settle.
	test( 'addProductsToCart settles on a retry after the first cart fetch failed', async () => {
		vi.useFakeTimers();
		const getCart = vi
			.fn()
			.mockRejectedValueOnce( new Error( 'Network failure.' ) )
			.mockRejectedValueOnce( new Error( 'Network failure.' ) )
			.mockRejectedValueOnce( new Error( 'Network failure.' ) )
			.mockResolvedValue( { products: [] } );
		const setCart = vi.fn().mockResolvedValue( {
			products: [ { product_slug: 'personal-bundle', meta: '' } ],
		} );
		mockCreateCartManagerClient.mockImplementation( () => ( {
			...createShoppingCartManagerClient( { getCart, setCart } ),
			getCartKeyForSiteSlug: async () => 123,
		} ) );
		mockGetServerCart.mockRejectedValue( new Error( 'Network failure.' ) );

		try {
			const firstAdd = addProductsToCart( 'example.wordpress.com', 'domain', cartItems, {
				throwOnError: true,
			} ).catch( ( error ) => error );
			await vi.runAllTimersAsync();
			expect( await firstAdd ).toBeInstanceOf( CartActionConnectionError );

			const retry = addProductsToCart( 'example.wordpress.com', 'domain', cartItems, {
				throwOnError: true,
			} );
			await vi.runAllTimersAsync();
			await expect( retry ).resolves.toBeUndefined();
			expect( setCart ).toHaveBeenCalledTimes( 1 );
		} finally {
			vi.useRealTimers();
			mockGetServerCart.mockReset();
		}
	} );

	// The lookup of the site slug can time out and return `no-site`, so a known site ID must skip it.
	test( 'addProductsToCart uses the cart key it receives and does not look up the site slug', async () => {
		await addProductsToCart( 'example.wordpress.com', 'domain', cartItems, { cartKey: 456 } );

		expect( mockGetCartKeyForSiteSlug ).not.toHaveBeenCalled();
		expect( mockForCartKey ).toHaveBeenCalledWith( 456 );
	} );

	test( 'replaceProductsInCart uses the cart key it receives and does not look up the site slug', async () => {
		await replaceProductsInCart( 'example.wordpress.com', cartItems, { cartKey: 456 } );

		expect( mockGetCartKeyForSiteSlug ).not.toHaveBeenCalled();
		expect( mockForCartKey ).toHaveBeenCalledWith( 456 );
	} );

	// Right after site creation the cart endpoint can hang, and the cart manager's request has no
	// time limit. A hung request must not stop the flow.
	describe( 'when the cart of the cart key does not answer', () => {
		beforeEach( () => vi.useFakeTimers() );

		afterEach( () => {
			vi.useRealTimers();
			mockGetServerCart.mockReset();
		} );

		test( 'addProductsToCart uses the cart key when a later attempt answers', async () => {
			mockGetServerCart
				.mockReturnValueOnce( new Promise( () => {} ) )
				.mockResolvedValue( { products: [] } );

			const result = addProductsToCart( 'example.wordpress.com', 'domain', cartItems, {
				cartKey: 456,
			} );
			await vi.advanceTimersByTimeAsync( 1000 );
			await result;

			expect( mockGetServerCart ).toHaveBeenCalledTimes( 2 );
			expect( mockGetCartKeyForSiteSlug ).not.toHaveBeenCalled();
			expect( mockForCartKey ).toHaveBeenCalledWith( 456 );
		} );

		test( 'addProductsToCart uses the cart key when an attempt answers after its time limit', async () => {
			mockGetServerCart
				.mockReturnValueOnce(
					new Promise( ( resolve ) => setTimeout( () => resolve( { products: [] } ), 1350 ) )
				)
				.mockReturnValue( new Promise( () => {} ) );

			const result = addProductsToCart( 'example.wordpress.com', 'domain', cartItems, {
				cartKey: 456,
			} );
			await vi.advanceTimersByTimeAsync( 1350 );
			await result;

			expect( mockGetServerCart ).toHaveBeenCalledTimes( 2 );
			expect( mockGetCartKeyForSiteSlug ).not.toHaveBeenCalled();
			expect( mockForCartKey ).toHaveBeenCalledWith( 456 );
		} );

		test( 'addProductsToCart looks up the site slug when no attempt answers', async () => {
			mockGetServerCart.mockReturnValue( new Promise( () => {} ) );

			const result = addProductsToCart( 'example.wordpress.com', 'domain', cartItems, {
				cartKey: 456,
			} );
			await vi.advanceTimersByTimeAsync( 3000 );
			await result;

			expect( mockGetServerCart ).toHaveBeenCalledTimes( 3 );
			expect( mockGetCartKeyForSiteSlug ).toHaveBeenCalledWith( 'example.wordpress.com' );
			expect( mockForCartKey ).toHaveBeenCalledWith( 123 );
		} );
	} );

	test( 'addProductsToCart looks up the site slug when it receives no cart key', async () => {
		await addProductsToCart( 'example.wordpress.com', 'domain', cartItems );

		expect( mockGetCartKeyForSiteSlug ).toHaveBeenCalledWith( 'example.wordpress.com' );
		expect( mockForCartKey ).toHaveBeenCalledWith( 123 );
	} );

	test( 'replaceProductsInCart looks up the site slug when it receives no cart key', async () => {
		await replaceProductsInCart( 'example.wordpress.com', cartItems );

		expect( mockGetCartKeyForSiteSlug ).toHaveBeenCalledWith( 'example.wordpress.com' );
		expect( mockForCartKey ).toHaveBeenCalledWith( 123 );
	} );

	// A caller can pass a site ID that is not set, such as the 0 or NaN of a missing value.
	test.each( [ 0, NaN, 'no-site' as const ] )(
		'addProductsToCart looks up the site slug when the cart key is %s',
		async ( cartKey ) => {
			await addProductsToCart( 'example.wordpress.com', 'domain', cartItems, { cartKey } );

			expect( mockGetCartKeyForSiteSlug ).toHaveBeenCalledWith( 'example.wordpress.com' );
			expect( mockForCartKey ).toHaveBeenCalledWith( 123 );
		}
	);

	describe( 'with a cart response error', () => {
		const responseError = new CartActionResponseError(
			'A stale product cannot be purchased.',
			'invalid-product'
		);
		const domainItem = { product_slug: 'dotcom_domain', meta: 'example.com' };

		function cartHolds( products: Array< { product_slug: string; meta: string } > ) {
			mockGetCartState.mockReturnValue( { responseCart: { products } } );
		}

		beforeEach( () => {
			mockCartActions.addProductsToCart.mockRejectedValue( responseError );
			mockCartActions.replaceProductsInCart.mockRejectedValue( responseError );
		} );

		// clearAllMocks keeps a mocked return value, so the cart of one test would stay for the next.
		afterEach( () => {
			mockGetCartState.mockReset();
		} );

		test( 'addProductsToCart resolves when the cart holds every requested item', async () => {
			cartHolds( [
				{ product_slug: 'personal-bundle', meta: '' },
				{ product_slug: 'dotcom_domain', meta: 'example.com' },
			] );

			await expect(
				addProductsToCart( 'example.wordpress.com', 'domain', [ ...cartItems, domainItem ], {
					throwOnError: true,
				} )
			).resolves.toBeUndefined();
		} );

		test( 'addProductsToCart rejects when a requested item is missing from the cart', async () => {
			cartHolds( [ { product_slug: 'personal-bundle', meta: '' } ] );

			await expect(
				addProductsToCart( 'example.wordpress.com', 'domain', [ ...cartItems, domainItem ], {
					throwOnError: true,
				} )
			).rejects.toBe( responseError );
		} );

		test( 'addProductsToCart rejects when the cart holds the slug with a different meta', async () => {
			cartHolds( [ { product_slug: 'dotcom_domain', meta: 'other.com' } ] );

			await expect(
				addProductsToCart( 'example.wordpress.com', 'domain', [ domainItem ], {
					throwOnError: true,
				} )
			).rejects.toBe( responseError );
		} );

		test( 'addProductsToCart resolves when the cart holds the meta in another letter case', async () => {
			cartHolds( [ { product_slug: 'domain_map', meta: 'example.com' } ] );

			await expect(
				addProductsToCart(
					'example.wordpress.com',
					'domain',
					[ { product_slug: 'domain_map', meta: 'Example.com' } ],
					{ throwOnError: true }
				)
			).resolves.toBeUndefined();
		} );

		test( 'addProductsToCart reads the cart of the cart key it receives for the missing-item check', async () => {
			cartHolds( [ { product_slug: 'personal-bundle', meta: '' } ] );

			await expect(
				addProductsToCart( 'example.wordpress.com', 'domain', cartItems, {
					throwOnError: true,
					cartKey: 456,
				} )
			).resolves.toBeUndefined();
			expect( mockGetCartState ).toHaveBeenCalled();
			expect( mockForCartKey.mock.calls ).toEqual( [ [ 456 ], [ 456 ] ] );
		} );

		test( 'addProductsToCart rejects when the cart state cannot be read', async () => {
			mockGetCartState.mockReturnValue( undefined );

			await expect(
				addProductsToCart( 'example.wordpress.com', 'domain', cartItems, { throwOnError: true } )
			).rejects.toBe( responseError );
		} );

		test( 'replaceProductsInCart resolves when the cart holds every requested item', async () => {
			cartHolds( [ { product_slug: 'personal-bundle', meta: '' } ] );

			await expect(
				replaceProductsInCart( 'example.wordpress.com', cartItems, { throwOnError: true } )
			).resolves.toBeUndefined();
		} );

		test( 'replaceProductsInCart rejects when a requested item is missing from the cart', async () => {
			cartHolds( [] );

			await expect(
				replaceProductsInCart( 'example.wordpress.com', cartItems, { throwOnError: true } )
			).rejects.toBe( responseError );
		} );

		test( 'replaceProductsInCart rejects when the cart also holds an item that was not requested', async () => {
			cartHolds( [
				{ product_slug: 'personal-bundle', meta: '' },
				{ product_slug: 'dotcom_domain', meta: 'other.com' },
			] );

			await expect(
				replaceProductsInCart( 'example.wordpress.com', cartItems, { throwOnError: true } )
			).rejects.toBe( responseError );
		} );

		// The cart manager rejects with the first message, which here is about the stale product.
		test( 'addProductsToCart rejects with the cart message that names the missing domain', async () => {
			mockGetCartState.mockReturnValue( {
				responseCart: {
					products: [ { product_slug: 'personal-bundle', meta: '' } ],
					messages: {
						errors: [
							{ code: 'invalid-product', message: 'A stale product cannot be purchased.' },
							{ code: 'domain-unavailable', message: 'Example.com is no longer available.' },
						],
					},
				},
			} );

			await expect(
				addProductsToCart( 'example.wordpress.com', 'domain', [ ...cartItems, domainItem ], {
					throwOnError: true,
				} )
			).rejects.toMatchObject( {
				code: 'domain-unavailable',
				message: 'Example.com is no longer available.',
			} );
		} );

		test.each( [
			[ 'a longer name before it', 'myexample.com is no longer available.' ],
			[ 'a longer name after it', 'example.com.au is no longer available.' ],
		] )(
			'addProductsToCart does not take a message that names the missing domain inside %s',
			async ( _case, message ) => {
				mockGetCartState.mockReturnValue( {
					responseCart: {
						products: [ { product_slug: 'personal-bundle', meta: '' } ],
						messages: {
							errors: [
								{ code: 'invalid-product', message: 'A stale product cannot be purchased.' },
								{ code: 'domain-unavailable', message },
							],
						},
					},
				} );

				await expect(
					addProductsToCart( 'example.wordpress.com', 'domain', [ ...cartItems, domainItem ], {
						throwOnError: true,
					} )
				).rejects.toBe( responseError );
			}
		);

		test( 'addProductsToCart takes a message that names the missing domain at the end of a sentence', async () => {
			mockGetCartState.mockReturnValue( {
				responseCart: {
					products: [ { product_slug: 'personal-bundle', meta: '' } ],
					messages: {
						errors: [
							{ code: 'invalid-product', message: 'A stale product cannot be purchased.' },
							{ code: 'domain-unavailable', message: 'Cannot register example.com.' },
						],
					},
				},
			} );

			await expect(
				addProductsToCart( 'example.wordpress.com', 'domain', [ ...cartItems, domainItem ], {
					throwOnError: true,
				} )
			).rejects.toMatchObject( {
				code: 'domain-unavailable',
				message: 'Cannot register example.com.',
			} );
		} );
	} );

	describe( 'with a cart connection error', () => {
		const connectionError = new CartActionConnectionError(
			'Network failure.',
			'SET_SERVER_CART_ERROR'
		);

		beforeEach( () => {
			mockCartActions.addProductsToCart.mockRejectedValue( connectionError );
			mockCartActions.replaceProductsInCart.mockRejectedValue( connectionError );
		} );

		// clearAllMocks keeps a mocked implementation, so the fetch of one test would stay for the next.
		afterEach( () => {
			mockGetCartState.mockReset();
			mockGetServerCart.mockReset();
		} );

		type CartProducts = Array< { product_slug: string; meta: string } >;
		const requestedProducts: CartProducts = [ { product_slug: 'personal-bundle', meta: '' } ];

		// The manager state is the cart from before the request. Each test gives it the opposite of
		// the server cart, so a helper that reads the manager state gets the wrong answer.
		function carts( { server, manager }: { server: CartProducts; manager: CartProducts } ) {
			mockGetServerCart.mockResolvedValue( { products: server } );
			mockGetCartState.mockReturnValue( { responseCart: { products: manager } } );
		}

		test( 'addProductsToCart resolves when the server cart holds every requested item', async () => {
			carts( { server: requestedProducts, manager: [] } );

			await expect(
				addProductsToCart( 'example.wordpress.com', 'domain', cartItems, { throwOnError: true } )
			).resolves.toBeUndefined();
			expect( mockGetServerCart ).toHaveBeenCalledWith( 123 );
		} );

		test( 'addProductsToCart fetches the server cart of the cart key it receives', async () => {
			carts( { server: requestedProducts, manager: [] } );

			await expect(
				addProductsToCart( 'example.wordpress.com', 'domain', cartItems, {
					throwOnError: true,
					cartKey: 456,
				} )
			).resolves.toBeUndefined();
			expect( mockGetServerCart ).toHaveBeenCalledWith( 456 );
		} );

		test( 'addProductsToCart rejects when the server cart does not hold a requested item', async () => {
			carts( { server: [], manager: requestedProducts } );

			await expect(
				addProductsToCart( 'example.wordpress.com', 'domain', cartItems, { throwOnError: true } )
			).rejects.toBe( connectionError );
		} );

		test( 'addProductsToCart rejects when the cart fetch fails too', async () => {
			mockGetCartState.mockReturnValue( { responseCart: { products: requestedProducts } } );
			mockGetServerCart.mockRejectedValue( new Error( 'Network failure.' ) );

			await expect(
				addProductsToCart( 'example.wordpress.com', 'domain', cartItems, { throwOnError: true } )
			).rejects.toBe( connectionError );
		} );

		test( 'addProductsToCart rejects when the cart fetch does not answer in time', async () => {
			vi.useFakeTimers();
			try {
				mockGetCartState.mockReturnValue( { responseCart: { products: requestedProducts } } );
				mockGetServerCart.mockReturnValue( new Promise( () => {} ) );

				const assertion = expect(
					addProductsToCart( 'example.wordpress.com', 'domain', cartItems, { throwOnError: true } )
				).rejects.toBe( connectionError );
				await vi.advanceTimersByTimeAsync( 10000 );
				await assertion;
			} finally {
				vi.useRealTimers();
			}
		} );

		test( 'replaceProductsInCart rejects when the server cart does not hold a requested item', async () => {
			carts( { server: [], manager: requestedProducts } );

			await expect(
				replaceProductsInCart( 'example.wordpress.com', cartItems, { throwOnError: true } )
			).rejects.toBe( connectionError );
		} );

		// The server cart lists account credits as a product. The manager never shows it as a cart
		// item, so it must not count as an item that the replace left behind.
		test( 'replaceProductsInCart resolves when the server cart also lists account credits', async () => {
			carts( {
				server: [ ...requestedProducts, { product_slug: 'wordpress-com-credits', meta: '' } ],
				manager: [],
			} );

			await expect(
				replaceProductsInCart( 'example.wordpress.com', cartItems, { throwOnError: true } )
			).resolves.toBeUndefined();
		} );

		test( 'replaceProductsInCart rejects when the server cart also holds a product that was not requested', async () => {
			carts( {
				server: [ ...requestedProducts, { product_slug: 'value_bundle', meta: '' } ],
				manager: [],
			} );

			await expect(
				replaceProductsInCart( 'example.wordpress.com', cartItems, { throwOnError: true } )
			).rejects.toBe( connectionError );
		} );
	} );
} );

describe( 'getNewSiteParams', () => {
	function testParams( partialParams: Partial< Parameters< typeof getNewSiteParams >[ 0 ] > = {} ) {
		return {
			flowToCheck: 'test-flow',
			themeSlugWithRepo: 'pub/test-theme',
			siteTitle: 'test site title',
			siteAccentColor: '#deface',
			useThemeHeadstart: false,
			siteVisibility: Visibility.Private,
			...partialParams,
			partnerBundle: partialParams.partnerBundle ?? null,
		} satisfies Parameters< typeof getNewSiteParams >[ 0 ];
	}

	test( 'siteVisibility set to publicly indexed', () => {
		expect(
			getNewSiteParams(
				testParams( {
					siteVisibility: Visibility.PublicIndexed,
				} )
			)
		).toEqual(
			expect.objectContaining( {
				public: Visibility.PublicIndexed,
				options: expect.objectContaining( {
					wpcom_public_coming_soon: 0,
				} ),
			} )
		);
	} );

	test( 'siteVisibility set to public but not indexed', () => {
		expect(
			getNewSiteParams(
				testParams( {
					siteVisibility: Visibility.PublicNotIndexed,
				} )
			)
		).toEqual(
			expect.objectContaining( {
				public: Visibility.PublicNotIndexed,
				options: expect.objectContaining( {
					wpcom_public_coming_soon: 1,
				} ),
			} )
		);
	} );

	test( 'siteVisibility set to private', () => {
		expect(
			getNewSiteParams(
				testParams( {
					siteVisibility: Visibility.Private,
				} )
			)
		).toEqual(
			expect.objectContaining( {
				public: Visibility.Private,
				options: expect.objectContaining( {
					wpcom_public_coming_soon: 0, // Private sites are not "private" from all traffic
				} ),
			} )
		);
	} );

	test( 'blog_name hint uses the site title when no site URL is present', () => {
		expect(
			getNewSiteParams(
				testParams( {
					siteUrl: undefined,
					siteTitle: 'Testing Inc.',
				} )
			)
		).toEqual(
			expect.objectContaining( {
				blog_name: 'Testing Inc.',
				find_available_url: true,
			} )
		);
	} );

	test.each( [ 'test-flow', ONBOARDING_FLOW, HOSTING_LP_FLOW, 'copy-site', 'do-it-for-me' ] )(
		'%s flow sends an empty blog_name when no site URL or title is present',
		( flowToCheck ) => {
			expect(
				getNewSiteParams(
					testParams( {
						flowToCheck,
						siteUrl: undefined,
						siteTitle: '',
					} )
				)
			).toEqual(
				expect.objectContaining( {
					blog_name: '',
					find_available_url: true,
				} )
			);
		}
	);

	test( 'blog_name hint uses the site URL when present', () => {
		expect(
			getNewSiteParams(
				testParams( {
					siteUrl: 'testing123.wordpress.com',
					siteTitle: 'Testing Inc.',
				} )
			)
		).toEqual(
			expect.objectContaining( {
				blog_name: 'testing123',
				find_available_url: false,
			} )
		);
	} );

	test( 'find_available_url is true when siteUrl is a custom domain', () => {
		expect(
			getNewSiteParams(
				testParams( {
					siteUrl: 'example.com',
					siteTitle: 'Testing Inc.',
				} )
			)
		).toEqual(
			expect.objectContaining( {
				blog_name: 'example.com',
				find_available_url: true,
			} )
		);
	} );

	test( 'find_available_url is false when siteUrl is a free .blog subdomain', () => {
		expect(
			getNewSiteParams(
				testParams( {
					siteUrl: 'mysite.tech.blog',
					siteTitle: 'Testing Inc.',
				} )
			)
		).toEqual(
			expect.objectContaining( {
				blog_name: 'mysite.tech.blog',
				find_available_url: false,
			} )
		);
	} );
} );
