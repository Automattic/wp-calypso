/**
 * @vitest-environment jsdom
 */

import {
	DOMAIN_FOR_GRAVATAR_FLOW,
	HUNDRED_YEAR_DOMAIN_FLOW,
	HUNDRED_YEAR_PLAN_FLOW,
} from '@automattic/onboarding';
import {
	getEmptyResponseCartProduct,
	ResponseCart,
	ResponseCartProduct,
	UseShoppingCart,
	useShoppingCart,
} from '@automattic/shopping-cart';
import { type MockedFunction, vi } from 'vitest';
import { renderHookWithProvider } from '../../../../test-helpers/testing-library';
import {
	recordDomainSearchStepSubmit,
	recordUseYourDomainButtonClick,
	recordSearchFormSubmitButtonClick,
} from '../analytics';
import { getCartKey, useWPCOMDomainSearchProps } from '../use-wpcom-domain-search-props';

vi.mock( '@automattic/shopping-cart', async () => ( {
	...( await vi.importActual< typeof import( '@automattic/shopping-cart' ) >(
		'@automattic/shopping-cart'
	) ),
	useShoppingCart: vi.fn(),
} ) );

vi.mock( '@automattic/calypso-config', () => {
	const config = () => 'development';
	config.isEnabled = ( flag: string ) => flag === 'domain-bundling';
	return { ...config, default: config };
} );

vi.mock( '../analytics', async () => ( {
	...( await vi.importActual< typeof import( '../analytics' ) >( '../analytics' ) ),
	recordDomainSearchStepSubmit: vi.fn().mockReturnValue( {
		type: 'test',
	} ),
	recordUseYourDomainButtonClick: vi.fn().mockReturnValue( {
		type: 'test',
	} ),
	recordSearchFormSubmitButtonClick: vi.fn().mockReturnValue( {
		type: 'test',
	} ),
} ) );

const mockUseShoppingCart = useShoppingCart as MockedFunction< typeof useShoppingCart >;

const buildShoppingCart = ( {
	responseCart,
	...overrides
}: Partial<
	Omit< UseShoppingCart, 'responseCart' > & { responseCart: Partial< ResponseCart > }
> = {} ): UseShoppingCart => ( {
	addProductsToCart: vi.fn(),
	removeProductFromCart: vi.fn(),
	applyCoupon: vi.fn(),
	removeCoupon: vi.fn(),
	updateLocation: vi.fn(),
	replaceProductInCart: vi.fn(),
	replaceProductsInCart: vi.fn(),
	reloadFromServer: vi.fn(),
	clearMessages: vi.fn(),
	isLoading: false,
	loadingError: undefined,
	loadingErrorType: undefined,
	isPendingUpdate: false,
	couponStatus: 'fresh',
	...overrides,
	responseCart: {
		products: [],
		sub_total_with_taxes_integer: 0,
		cart_key: 1,
		total_tax: '2',
		coupon_savings_total_integer: 2,
		next_domain_is_free: false,
		next_domain_condition: '',
		blog_id: 1,
		total_tax_integer: 0,
		total_tax_breakdown: [],
		total_cost: 0,
		total_cost_integer: 0,
		sub_total_integer: 0,
		credits_integer: 0,
		gift_details: undefined,
		is_gift_purchase: false,
		currency: 'USD',
		allowed_payment_methods: [],
		coupon: '',
		is_coupon_applied: false,
		has_auto_renew_coupon_been_automatically_applied: false,
		locale: 'en',
		is_signup: false,
		messages: undefined,
		cart_generated_at_timestamp: 0,
		tax: {
			display_taxes: false,
			location: {},
		},
		...responseCart,
	},
} );

const buildProduct = ( overrides: Partial< ResponseCartProduct > = {} ): ResponseCartProduct => ( {
	...getEmptyResponseCartProduct(),
	...overrides,
} );

const defaultProps = {
	flowName: 'flow-name',
	flowAllowsMultipleDomainsInCart: true,
	analyticsSection: 'analytics-section',
	events: {
		onContinue: vi.fn(),
	},
};

describe( 'useWPCOMDomainSearchProps', () => {
	beforeEach( () => {
		mockUseShoppingCart.mockReturnValue( buildShoppingCart() );
	} );

	it( 'returns the expected structure for the items in the domain search cart', () => {
		mockUseShoppingCart.mockReturnValue(
			buildShoppingCart( {
				responseCart: {
					products: [
						buildProduct( {
							uuid: 'dotcom',
							product_slug: 'dotcom_domain',
							is_domain_registration: true,
							meta: 'my-domain.com',
							item_subtotal_integer: 5000,
						} ),
					],
				},
			} )
		);

		const { result } = renderHookWithProvider( () => useWPCOMDomainSearchProps( defaultProps ) );

		expect( result.current.cart.items ).toEqual( [
			{
				uuid: 'dotcom',
				domain: 'my-domain',
				tld: 'com',
				price: '$50',
				salePrice: undefined,
			},
		] );
	} );

	describe( 'domain ordering', () => {
		it( 'puts the bundled domain at the top', () => {
			mockUseShoppingCart.mockReturnValue(
				buildShoppingCart( {
					responseCart: {
						bundled_domain: 'my-domain.com',
						products: [
							buildProduct( {
								uuid: 'dotcom2',
								product_slug: 'dotcom_domain',
								is_domain_registration: true,
								meta: 'my-domain2.com',
								item_subtotal_integer: 50_00,
							} ),
							buildProduct( {
								uuid: 'dotcom',
								product_slug: 'dotcom_domain',
								is_domain_registration: true,
								meta: 'my-domain.com',
								item_subtotal_integer: 10_00,
							} ),
						],
					},
				} )
			);

			const { result } = renderHookWithProvider( () => useWPCOMDomainSearchProps( defaultProps ) );

			expect( result.current.cart.items ).toEqual( [
				expect.objectContaining( { uuid: 'dotcom' } ),
				expect.objectContaining( { uuid: 'dotcom2' } ),
			] );
		} );

		it( 'puts the most expensive domain at the top', () => {
			mockUseShoppingCart.mockReturnValue(
				buildShoppingCart( {
					responseCart: {
						products: [
							buildProduct( {
								uuid: 'dotcom',
								meta: 'my-domain.com',
								item_subtotal_integer: 5_000,
								is_domain_registration: true,
							} ),
							buildProduct( {
								uuid: 'dotcom2',
								meta: 'my-domain2.com',
								item_subtotal_integer: 100_00,
								is_domain_registration: true,
							} ),
						],
					},
				} )
			);

			const { result } = renderHookWithProvider( () => useWPCOMDomainSearchProps( defaultProps ) );

			expect( result.current.cart.items ).toEqual( [
				expect.objectContaining( { uuid: 'dotcom2' } ),
				expect.objectContaining( { uuid: 'dotcom' } ),
			] );
		} );
	} );

	describe( 'free domain for the first year', () => {
		describe( 'config.priceRules.freeForFirstYear', () => {
			it( 'returns true if there are no items in the cart, isFreeForFirstYear is true, and there is no plan in the cart', () => {
				mockUseShoppingCart.mockReturnValue(
					buildShoppingCart( {
						responseCart: {
							products: [],
						},
					} )
				);

				const { result } = renderHookWithProvider( () =>
					useWPCOMDomainSearchProps( { ...defaultProps, isFirstDomainFreeForFirstYear: true } )
				);

				expect( result.current.config.priceRules.freeForFirstYear ).toBe( true );
			} );

			it( 'defers to the cart flag coming from the server if there is a plan in the cart', () => {
				mockUseShoppingCart.mockReturnValue(
					buildShoppingCart( {
						responseCart: {
							next_domain_is_free: false,
							products: [ buildProduct( { product_slug: 'business-bundle' } ) ],
						},
					} )
				);

				const { result } = renderHookWithProvider( () =>
					useWPCOMDomainSearchProps( { ...defaultProps, isFirstDomainFreeForFirstYear: true } )
				);

				expect( result.current.config.priceRules.freeForFirstYear ).toBe( false );
			} );
		} );

		it( 'renders the first domain as free if config.priceRules.freeForFirstYear is true', () => {
			mockUseShoppingCart.mockReturnValue(
				buildShoppingCart( {
					responseCart: {
						products: [
							buildProduct( {
								uuid: 'dotcom',
								product_slug: 'dotcom_domain',
								meta: 'my-domain.com',
								is_domain_registration: true,
								item_original_cost_integer: 17100,
								item_original_subtotal_integer: 17100,
								item_subtotal_integer: 17100,
							} ),
							buildProduct( {
								uuid: 'dotcom2',
								product_slug: 'dotcomdotbr_domain',
								meta: 'myfefe.com.br',
								is_domain_registration: true,
								item_original_cost_integer: 9900,
								item_original_subtotal_integer: 9900,
								item_subtotal_integer: 9900,
							} ),
						],
					},
				} )
			);

			const { result } = renderHookWithProvider( () =>
				useWPCOMDomainSearchProps( { ...defaultProps, isFirstDomainFreeForFirstYear: true } )
			);

			expect( result.current.cart.items ).toEqual( [
				expect.objectContaining( { uuid: 'dotcom', salePrice: '$0', price: '$171' } ),
				expect.objectContaining( { uuid: 'dotcom2', salePrice: undefined, price: '$99' } ),
			] );
		} );

		it( 'keeps config.priceRules.freeForFirstYearDomains set to the free domain after it has been added to the cart', () => {
			mockUseShoppingCart.mockReturnValue(
				buildShoppingCart( {
					responseCart: {
						products: [
							buildProduct( {
								uuid: 'dotcom',
								product_slug: 'dotcom_domain',
								meta: 'my-domain.com',
								is_domain_registration: true,
								item_original_cost_integer: 17100,
								item_original_subtotal_integer: 17100,
								item_subtotal_integer: 17100,
							} ),
						],
					},
				} )
			);

			const { result } = renderHookWithProvider( () =>
				useWPCOMDomainSearchProps( { ...defaultProps, isFirstDomainFreeForFirstYear: true } )
			);

			// freeForFirstYear should be false (the free slot is taken),
			// but freeForFirstYearDomains should contain the added domain so it still shows $0.
			expect( result.current.config.priceRules.freeForFirstYear ).toBe( false );
			expect( result.current.config.priceRules.freeForFirstYearDomains ).toEqual( [
				'my-domain.com',
			] );
		} );

		it( 'does not render any domain as free if there are only premium domains in the cart and config.priceRules.freeForFirstYear is true', () => {
			mockUseShoppingCart.mockReturnValue(
				buildShoppingCart( {
					responseCart: {
						products: [
							buildProduct( {
								uuid: 'dotcom',
								product_slug: 'dotcom_domain',
								meta: 'my-premium-domain.com',
								is_domain_registration: true,
								item_original_cost_integer: 1000_00,
								item_original_subtotal_integer: 1000_00,
								item_subtotal_integer: 1000_00,
								extra: {
									premium: true,
								},
							} ),
						],
					},
				} )
			);

			const { result } = renderHookWithProvider( () =>
				useWPCOMDomainSearchProps( { ...defaultProps, isFirstDomainFreeForFirstYear: true } )
			);

			expect( result.current.cart.items ).toEqual( [
				expect.objectContaining( { uuid: 'dotcom', salePrice: undefined, price: '$1,000' } ),
			] );
		} );

		it( 'does not render a bundle member as free even when it is the most expensive domain', () => {
			mockUseShoppingCart.mockReturnValue(
				buildShoppingCart( {
					responseCart: {
						products: [
							buildProduct( {
								uuid: 'bundle-net',
								product_slug: 'dotnet_domain',
								meta: 'my-bundle.net',
								is_domain_registration: true,
								item_original_cost_integer: 18_00,
								item_original_subtotal_integer: 18_00,
								item_subtotal_integer: 18_00,
								extra: {
									domain_bundle_group_id: 'v1.test.deadbeef',
								},
							} ),
							buildProduct( {
								uuid: 'standalone',
								product_slug: 'dotcom_domain',
								meta: 'my-standalone.com',
								is_domain_registration: true,
								item_original_cost_integer: 10_00,
								item_original_subtotal_integer: 10_00,
								item_subtotal_integer: 10_00,
							} ),
						],
					},
				} )
			);

			const { result } = renderHookWithProvider( () =>
				useWPCOMDomainSearchProps( { ...defaultProps, isFirstDomainFreeForFirstYear: true } )
			);

			// The free promo skips the bundle member (the server excludes bundle
			// domains from plan credit) and lands on the standalone domain.
			expect( result.current.cart.items ).toEqual( [
				expect.objectContaining( { uuid: 'bundle-net', salePrice: undefined, price: '$18' } ),
				expect.objectContaining( { uuid: 'standalone', salePrice: '$0', price: '$10' } ),
			] );
		} );

		it( 'does not render any domain as free when the cart holds only bundle members', () => {
			mockUseShoppingCart.mockReturnValue(
				buildShoppingCart( {
					responseCart: {
						products: [
							buildProduct( {
								uuid: 'bundle-com',
								product_slug: 'dotcom_domain',
								meta: 'my-bundle.com',
								is_domain_registration: true,
								item_original_cost_integer: 13_00,
								item_original_subtotal_integer: 13_00,
								item_subtotal_integer: 13_00,
								extra: {
									domain_bundle_group_id: 'v1.test.deadbeef',
								},
							} ),
							buildProduct( {
								uuid: 'bundle-net',
								product_slug: 'dotnet_domain',
								meta: 'my-bundle.net',
								is_domain_registration: true,
								item_original_cost_integer: 18_00,
								item_original_subtotal_integer: 18_00,
								item_subtotal_integer: 18_00,
								extra: {
									domain_bundle_group_id: 'v1.test.deadbeef',
								},
							} ),
						],
					},
				} )
			);

			const { result } = renderHookWithProvider( () =>
				useWPCOMDomainSearchProps( { ...defaultProps, isFirstDomainFreeForFirstYear: true } )
			);

			expect( result.current.cart.items ).toEqual( [
				expect.objectContaining( { uuid: 'bundle-net', salePrice: undefined, price: '$18' } ),
				expect.objectContaining( { uuid: 'bundle-com', salePrice: undefined, price: '$13' } ),
			] );
		} );

		it( 'renders the first non-premium domain as free if config.priceRules.freeForFirstYear is true and there is a premium domain in the cart', () => {
			mockUseShoppingCart.mockReturnValue(
				buildShoppingCart( {
					responseCart: {
						products: [
							buildProduct( {
								uuid: 'dotcom',
								product_slug: 'dotcom_domain',
								meta: 'my-premium-domain.com',
								is_domain_registration: true,
								item_original_cost_integer: 1000_00,
								item_original_subtotal_integer: 1000_00,
								item_subtotal_integer: 1000_00,
								extra: {
									premium: true,
								},
							} ),
							buildProduct( {
								uuid: 'dotcom2',
								product_slug: 'dotcom_domain',
								meta: 'my-regular-domain.com',
								is_domain_registration: true,
								item_original_cost_integer: 10_00,
								item_original_subtotal_integer: 10_00,
								item_subtotal_integer: 10_00,
							} ),
						],
					},
				} )
			);

			const { result } = renderHookWithProvider( () =>
				useWPCOMDomainSearchProps( { ...defaultProps, isFirstDomainFreeForFirstYear: true } )
			);

			expect( result.current.cart.items ).toEqual( [
				expect.objectContaining( { uuid: 'dotcom', salePrice: undefined, price: '$1,000' } ),
				expect.objectContaining( { uuid: 'dotcom2', salePrice: '$0', price: '$10' } ),
			] );
		} );

		it( 'renders the first non-premium domain as free if config.priceRules.freeForFirstYear is true and there is more than one premium domain in the cart', () => {
			mockUseShoppingCart.mockReturnValue(
				buildShoppingCart( {
					responseCart: {
						products: [
							buildProduct( {
								uuid: 'dotcom',
								product_slug: 'dotcom_domain',
								meta: 'my-premium-domain.com',
								is_domain_registration: true,
								item_original_cost_integer: 1000_00,
								item_original_subtotal_integer: 1000_00,
								item_subtotal_integer: 1000_00,
								extra: {
									premium: true,
								},
							} ),
							buildProduct( {
								uuid: 'dotcom2',
								product_slug: 'dotcom_domain',
								meta: 'my-premium-domain2.com',
								is_domain_registration: true,
								item_original_cost_integer: 5_00,
								item_original_subtotal_integer: 5_00,
								item_subtotal_integer: 5_00,
								extra: {
									premium: true,
								},
							} ),
							buildProduct( {
								uuid: 'dotcom3',
								product_slug: 'dotcom_domain',
								meta: 'my-regular-domain.com',
								is_domain_registration: true,
								item_original_cost_integer: 10_00,
								item_original_subtotal_integer: 10_00,
								item_subtotal_integer: 10_00,
							} ),
						],
					},
				} )
			);

			const { result } = renderHookWithProvider( () =>
				useWPCOMDomainSearchProps( { ...defaultProps, isFirstDomainFreeForFirstYear: true } )
			);

			expect( result.current.cart.items ).toEqual( [
				expect.objectContaining( { uuid: 'dotcom', salePrice: undefined, price: '$1,000' } ),
				expect.objectContaining( { uuid: 'dotcom3', salePrice: '$0', price: '$10' } ),
				expect.objectContaining( { uuid: 'dotcom2', salePrice: undefined, price: '$5' } ),
			] );
		} );
	} );

	describe( 'config.priceRules.freeForFirstYearTlds', () => {
		it( 'passes through the flow-provided list while the credit is still available in the stepper', () => {
			mockUseShoppingCart.mockReturnValue(
				buildShoppingCart( { responseCart: { products: [] } } )
			);

			const { result } = renderHookWithProvider( () =>
				useWPCOMDomainSearchProps( {
					...defaultProps,
					isFirstDomainFreeForFirstYear: true,
					config: { priceRules: { freeForFirstYearTlds: [ 'blog', 'art' ] } },
				} )
			);

			expect( result.current.config.priceRules.freeForFirstYearTlds ).toEqual( [ 'blog', 'art' ] );
		} );

		it( 'clears the flow-provided list once the free slot is taken in the stepper', () => {
			mockUseShoppingCart.mockReturnValue(
				buildShoppingCart( {
					responseCart: {
						products: [
							buildProduct( {
								uuid: 'dotblog',
								product_slug: 'blog_domain',
								meta: 'my-domain.blog',
								is_domain_registration: true,
								item_original_cost_integer: 1000,
								item_subtotal_integer: 1000,
							} ),
						],
					},
				} )
			);

			const { result } = renderHookWithProvider( () =>
				useWPCOMDomainSearchProps( {
					...defaultProps,
					isFirstDomainFreeForFirstYear: true,
					config: { priceRules: { freeForFirstYearTlds: [ 'blog', 'art' ] } },
				} )
			);

			expect( result.current.config.priceRules.freeForFirstYearTlds ).toBeUndefined();
		} );

		it( 'derives the list from next_domain_condition when the plan is in the cart and the credit is available', () => {
			mockUseShoppingCart.mockReturnValue(
				buildShoppingCart( {
					responseCart: {
						next_domain_is_free: true,
						next_domain_condition: 'blog,art',
						products: [ buildProduct( { product_slug: 'business-bundle' } ) ],
					},
				} )
			);

			const { result } = renderHookWithProvider( () =>
				useWPCOMDomainSearchProps( { ...defaultProps, isFirstDomainFreeForFirstYear: true } )
			);

			expect( result.current.config.priceRules.freeForFirstYearTlds ).toEqual( [ 'blog', 'art' ] );
		} );

		it( 'does not restrict by TLD when the plan is in the cart but the credit has already been used', () => {
			mockUseShoppingCart.mockReturnValue(
				buildShoppingCart( {
					responseCart: {
						next_domain_is_free: false,
						next_domain_condition: 'blog,art',
						products: [ buildProduct( { product_slug: 'business-bundle' } ) ],
					},
				} )
			);

			const { result } = renderHookWithProvider( () =>
				useWPCOMDomainSearchProps( { ...defaultProps, isFirstDomainFreeForFirstYear: true } )
			);

			expect( result.current.config.priceRules.freeForFirstYearTlds ).toBeUndefined();
		} );
	} );

	describe( 'total price', () => {
		it( 'returns the total price for the cart', () => {
			mockUseShoppingCart.mockReturnValue(
				buildShoppingCart( {
					responseCart: {
						products: [
							buildProduct( {
								uuid: 'dotcom',
								item_subtotal_integer: 50_00,
								item_original_cost_integer: 100_00,
								is_domain_registration: true,
								meta: 'my-domain.com',
								product_slug: 'dotcom_domain',
							} ),
							buildProduct( {
								uuid: 'dotcom2',
								item_subtotal_integer: 10_00,
								item_original_cost_integer: 20_00,
								is_domain_registration: true,
								meta: 'my-domain2.com',
								product_slug: 'dotcom_domain',
							} ),
						],
					},
				} )
			);

			const { result } = renderHookWithProvider( () => useWPCOMDomainSearchProps( defaultProps ) );

			expect( result.current.cart.total ).toEqual( '$60' );
		} );

		it( 'returns the total price for the cart with the first non-premium domain free if config.priceRules.freeForFirstYear is true', () => {
			mockUseShoppingCart.mockReturnValue(
				buildShoppingCart( {
					responseCart: {
						products: [
							buildProduct( {
								uuid: 'dotcom',
								item_subtotal_integer: 1000_00,
								item_original_cost_integer: 1000_00,
								is_domain_registration: true,
								meta: 'my-premium-domain.com',
								product_slug: 'dotcom_domain',
								extra: {
									premium: true,
								},
							} ),
							buildProduct( {
								uuid: 'dotcom2',
								item_subtotal_integer: 50_00,
								item_original_cost_integer: 50_00,
								is_domain_registration: true,
								meta: 'my-premium-domain2.com',
								product_slug: 'dotcom_domain',
								extra: {
									premium: true,
								},
							} ),
							buildProduct( {
								uuid: 'dotcom3',
								item_subtotal_integer: 10_00,
								item_original_cost_integer: 20_00,
								is_domain_registration: true,
								meta: 'my-regular-domain3.com',
								product_slug: 'dotcom_domain',
							} ),
						],
					},
				} )
			);

			const { result } = renderHookWithProvider( () =>
				useWPCOMDomainSearchProps( { ...defaultProps, isFirstDomainFreeForFirstYear: true } )
			);

			expect( result.current.cart.total ).toEqual( '$1,050' );
		} );
	} );

	it( 'returns the promotional price if there is one', () => {
		mockUseShoppingCart.mockReturnValue(
			buildShoppingCart( {
				responseCart: {
					products: [
						buildProduct( {
							uuid: 'dotcom',
							product_slug: 'dotcom_domain',
							is_domain_registration: true,
							meta: 'my-domain.com',
							item_original_cost_integer: 3000,
							item_subtotal_integer: 2500,
							cost_overrides: [
								{
									does_override_original_cost: false,
									human_readable_reason: 'Sale_Coupon->apply_sale_discount',
									new_subtotal_integer: 25,
									old_subtotal_integer: 30,
									override_code: 'sale_coupon',
									percentage: 0,
									first_unit_only: false,
								},
							],
						} ),
					],
				},
			} )
		);

		const { result } = renderHookWithProvider( () => useWPCOMDomainSearchProps( defaultProps ) );

		expect( result.current.cart.items ).toEqual( [
			{
				uuid: 'dotcom',
				domain: 'my-domain',
				tld: 'com',
				price: '$30',
				salePrice: '$25',
			},
		] );
	} );

	it( 'returns only domain mappings, registrations, transfers and internal moves in the cart', () => {
		mockUseShoppingCart.mockReturnValue(
			buildShoppingCart( {
				responseCart: {
					products: [
						buildProduct( {
							product_slug: 'dotcom_domain',
							is_domain_registration: true,
							meta: 'my-domain.com',
							uuid: 'dotcom',
						} ),
						buildProduct( {
							product_slug: 'domain_map',
							meta: 'external-map.com',
							uuid: 'mapping',
						} ),
						buildProduct( {
							product_slug: 'domain_transfer',
							meta: 'transfer.com',
							uuid: 'transfer',
						} ),
						buildProduct( {
							product_slug: 'domain_move_internal',
							meta: 'internal-move.com',
							uuid: 'move',
						} ),
						buildProduct( {
							product_slug: 'value_bundle',
							uuid: 'plan',
						} ),
					],
				},
			} )
		);

		const { result } = renderHookWithProvider( () => useWPCOMDomainSearchProps( defaultProps ) );

		expect( result.current.cart.items ).toEqual( [
			expect.objectContaining( { uuid: 'dotcom' } ),
			expect.objectContaining( { uuid: 'mapping' } ),
			expect.objectContaining( { uuid: 'transfer' } ),
			expect.objectContaining( { uuid: 'move' } ),
		] );
	} );

	it( 'finds items in the cart', () => {
		mockUseShoppingCart.mockReturnValue(
			buildShoppingCart( {
				responseCart: {
					products: [
						buildProduct( {
							uuid: 'dotcom',
							meta: 'my-domain.com',
							product_slug: 'dotcom_domain',
							is_domain_registration: true,
						} ),
					],
				},
			} )
		);

		const { result } = renderHookWithProvider( () => useWPCOMDomainSearchProps( defaultProps ) );

		expect( result.current.cart.hasItem( 'my-domain.com' ) ).toBe( true );
		expect( result.current.cart.hasItem( 'external-map.com' ) ).toBe( false );
	} );

	it( 'returns no items from the cart if flowAllowsMultipleDomainsInCart is false', () => {
		mockUseShoppingCart.mockReturnValue(
			buildShoppingCart( {
				responseCart: {
					products: [
						buildProduct( {
							product_slug: 'dotcom_domain',
							is_domain_registration: true,
							meta: 'my-domain.com',
						} ),
					],
				},
			} )
		);

		const { result } = renderHookWithProvider( () =>
			useWPCOMDomainSearchProps( {
				...defaultProps,
				flowAllowsMultipleDomainsInCart: false,
			} )
		);

		expect( result.current.cart.items ).toEqual( [] );
	} );

	it( 'calls beforeAddDomainToCart so it is possible to modify the domain before it is added to the cart', () => {
		const beforeAddDomainToCart = vi.fn().mockImplementation( ( domain ) => domain );

		mockUseShoppingCart.mockReturnValue( buildShoppingCart() );

		const { result } = renderHookWithProvider( () =>
			useWPCOMDomainSearchProps( {
				...defaultProps,
				events: {
					...defaultProps.events,
					beforeAddDomainToCart,
				},
			} )
		);

		result.current.cart.onAddItem( {
			domain_name: 'my-domain.com',
			product_slug: 'domain',
			supports_privacy: true,
		} );

		expect( beforeAddDomainToCart ).toHaveBeenCalledWith( {
			meta: 'my-domain.com',
			product_slug: 'domain',
			extra: {
				flow_name: 'flow-name',
				privacy: true,
				privacy_available: true,
			},
		} );
	} );

	describe( 'internal domain moves', () => {
		const ownedDomain = {
			domain_name: 'owned-domain.com',
			product_slug: 'domain_move_internal',
			supports_privacy: false,
		};

		it( 'continues with the domain without touching a siteless cart', async () => {
			const replaceProductsInCart = vi.fn();
			const onContinue = vi.fn();
			mockUseShoppingCart.mockReturnValue( buildShoppingCart( { replaceProductsInCart } ) );

			const { result } = renderHookWithProvider( () =>
				useWPCOMDomainSearchProps( {
					...defaultProps,
					events: { ...defaultProps.events, onContinue },
				} )
			);

			await result.current.cart.onAddItem( ownedDomain );

			expect( replaceProductsInCart ).not.toHaveBeenCalled();
			expect( onContinue ).toHaveBeenCalledWith( [
				{
					product_slug: 'domain_move_internal',
					meta: 'owned-domain.com',
					extra: { flow_name: 'flow-name' },
				},
			] );
		} );

		it( 'marks a move of a domain connected to another site', async () => {
			const onContinue = vi.fn();
			mockUseShoppingCart.mockReturnValue( buildShoppingCart() );

			const { result } = renderHookWithProvider( () =>
				useWPCOMDomainSearchProps( {
					...defaultProps,
					events: { ...defaultProps.events, onContinue },
				} )
			);

			await result.current.cart.onAddItem( {
				...ownedDomain,
				status: 'mapped_to_other_site_same_user',
			} );

			expect( onContinue ).toHaveBeenCalledWith( [
				{
					product_slug: 'domain_move_internal',
					meta: 'owned-domain.com',
					extra: { flow_name: 'flow-name', is_connected_domain_move: true },
				},
			] );
		} );

		it( 'records the site a moved domain is on now', async () => {
			const onContinue = vi.fn();
			mockUseShoppingCart.mockReturnValue( buildShoppingCart() );

			const { result } = renderHookWithProvider( () =>
				useWPCOMDomainSearchProps( {
					...defaultProps,
					events: { ...defaultProps.events, onContinue },
				} )
			);

			await result.current.cart.onAddItem( { ...ownedDomain, will_remove_from_site: 123 } );

			expect( onContinue ).toHaveBeenCalledWith( [
				{
					product_slug: 'domain_move_internal',
					meta: 'owned-domain.com',
					extra: { flow_name: 'flow-name', move_source_site_id: 123 },
				},
			] );
		} );

		it( 'carries the domains already in the siteless cart along, after the moved domain', async () => {
			const onContinue = vi.fn();
			const existingDomain = buildProduct( {
				product_slug: 'dotcom_domain',
				meta: 'new-domain.com',
				is_domain_registration: true,
				uuid: 'existing',
			} );
			mockUseShoppingCart.mockReturnValue(
				buildShoppingCart( { responseCart: { products: [ existingDomain ] } } )
			);

			const { result } = renderHookWithProvider( () =>
				useWPCOMDomainSearchProps( {
					...defaultProps,
					events: { ...defaultProps.events, onContinue },
				} )
			);

			await result.current.cart.onAddItem( ownedDomain );

			expect( onContinue ).toHaveBeenCalledWith( [
				expect.objectContaining( {
					product_slug: 'domain_move_internal',
					meta: 'owned-domain.com',
				} ),
				expect.objectContaining( { uuid: 'existing', meta: 'new-domain.com' } ),
			] );
		} );

		it( 'adds the domain to a site cart like any other domain', async () => {
			const replaceProductsInCart = vi.fn().mockResolvedValue( {
				products: [ { meta: 'owned-domain.com', product_slug: 'domain_move_internal' } ],
			} );
			const onContinue = vi.fn();
			mockUseShoppingCart.mockReturnValue( buildShoppingCart( { replaceProductsInCart } ) );

			const { result } = renderHookWithProvider( () =>
				useWPCOMDomainSearchProps( {
					...defaultProps,
					currentSiteId: 123,
					events: { ...defaultProps.events, onContinue },
				} )
			);

			await result.current.cart.onAddItem( ownedDomain );

			expect( replaceProductsInCart ).toHaveBeenCalledWith( [
				{
					product_slug: 'domain_move_internal',
					meta: 'owned-domain.com',
					extra: { flow_name: 'flow-name' },
				},
			] );
			expect( onContinue ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'cart key', () => {
		it( 'returns the site id if provided', () => {
			expect( getCartKey( { isLoggedIn: false, currentSiteId: 123 } ) ).toBe( 123 );
		} );

		it( 'returns the no-site cart key if the user is logged in and no site id is provided', () => {
			expect( getCartKey( { isLoggedIn: true, currentSiteId: undefined } ) ).toBe( 'no-site' );
		} );

		it( 'returns the no-user cart key if the user is not logged in and no site id is provided', () => {
			expect( getCartKey( { isLoggedIn: false, currentSiteId: undefined } ) ).toBe( 'no-user' );
		} );
	} );

	it( 'calls the step submission tracking when onContinue is invoked', () => {
		mockUseShoppingCart.mockReturnValue(
			buildShoppingCart( {
				responseCart: {
					products: [
						buildProduct( {
							meta: 'my-domain.com',
							product_slug: 'dotcom_domain',
							is_domain_registration: true,
						} ),
					],
				},
			} )
		);

		const onContinue = vi.fn();
		const { result } = renderHookWithProvider( () =>
			useWPCOMDomainSearchProps( {
				...defaultProps,
				events: { ...defaultProps.events, onContinue },
			} )
		);

		result.current.events.onContinue();

		expect( recordDomainSearchStepSubmit ).toHaveBeenCalledWith(
			{ domain_name: 'my-domain.com' },
			'analytics-section'
		);
	} );

	it( 'calls onContinue with the domain items when events.onContinue is invoked', () => {
		mockUseShoppingCart.mockReturnValue(
			buildShoppingCart( {
				responseCart: {
					products: [
						buildProduct( {
							product_slug: 'dotcom_domain',
							is_domain_registration: true,
							meta: 'my-domain.com',
						} ),
					],
				},
			} )
		);

		const onContinue = vi.fn();

		const { result } = renderHookWithProvider( () =>
			useWPCOMDomainSearchProps( {
				...defaultProps,
				events: { ...defaultProps.events, onContinue },
			} )
		);

		result.current.events.onContinue();

		expect( onContinue ).toHaveBeenCalledWith( [
			expect.objectContaining( { meta: 'my-domain.com', product_slug: 'dotcom_domain' } ),
		] );
	} );

	it( 'calls onContinue after selecting a domain if flowAllowsMultipleDomainsInCart is false', async () => {
		const replaceProductsInCart = vi.fn().mockReturnValue( {
			products: [
				{
					meta: 'my-domain.com',
					product_slug: 'domain',
					supports_privacy: false,
				},
			],
		} );

		mockUseShoppingCart.mockReturnValue(
			buildShoppingCart( {
				replaceProductsInCart,
			} )
		);

		const onContinue = vi.fn();

		const { result } = renderHookWithProvider( () =>
			useWPCOMDomainSearchProps( {
				...defaultProps,
				flowAllowsMultipleDomainsInCart: false,
				events: {
					...defaultProps.events,
					onContinue,
				},
			} )
		);

		await result.current.cart.onAddItem( {
			domain_name: 'my-domain.com',
			product_slug: 'domain',
			supports_privacy: false,
		} );

		expect( replaceProductsInCart ).toHaveBeenCalledWith( [
			{
				meta: 'my-domain.com',
				product_slug: 'domain',
				extra: {
					flow_name: 'flow-name',
				},
			},
		] );

		expect( onContinue ).toHaveBeenCalledWith( [
			{ meta: 'my-domain.com', product_slug: 'domain', supports_privacy: false },
		] );
	} );

	it( 'does not call onContinue after selecting a domain if flowAllowsMultipleDomainsInCart is true', async () => {
		const replaceProductsInCart = vi.fn().mockReturnValue( {
			products: [
				{
					meta: 'my-domain.com',
					product_slug: 'domain',
					supports_privacy: false,
				},
			],
		} );

		mockUseShoppingCart.mockReturnValue(
			buildShoppingCart( {
				replaceProductsInCart,
			} )
		);

		const onContinue = vi.fn();

		const { result } = renderHookWithProvider( () =>
			useWPCOMDomainSearchProps( {
				...defaultProps,
				flowAllowsMultipleDomainsInCart: true,
				events: {
					...defaultProps.events,
					onContinue,
				},
			} )
		);

		await result.current.cart.onAddItem( {
			domain_name: 'my-domain.com',
			product_slug: 'domain',
			supports_privacy: false,
		} );

		expect( replaceProductsInCart ).toHaveBeenCalledWith( [
			{
				meta: 'my-domain.com',
				product_slug: 'domain',
				extra: {
					flow_name: 'flow-name',
				},
			},
		] );

		expect( onContinue ).not.toHaveBeenCalled();
	} );

	describe( 'onAddBundle', () => {
		const bundle = {
			sld: 'example',
			domains: [
				{
					domain: 'example.com',
					cost: '$22.00',
					raw_price: 22,
					product_slug: 'domain_reg',
					supports_privacy: true,
				},
				{
					domain: 'example.net',
					cost: '$18.00',
					raw_price: 18,
					product_slug: 'dotnet_domain',
				},
			],
			bundle_price: 32,
			original_price: 40,
			discount_percent: 20,
			category: 'business',
			bundle_id: 'example_business',
			bundle_group_id: 'server-issued-group-id',
			catalogue_version: '3',
		};

		it( 'adds one product per bundle member, with the server-issued bundle extras, in a single cart call', async () => {
			const replaceProductsInCart = vi.fn().mockResolvedValue( {
				products: [
					{
						meta: 'example.com',
						product_slug: 'domain_reg',
						extra: { domain_bundle_group_id: 'server-issued-group-id' },
					},
					{
						meta: 'example.net',
						product_slug: 'dotnet_domain',
						extra: { domain_bundle_group_id: 'server-issued-group-id' },
					},
				],
			} );

			mockUseShoppingCart.mockReturnValue(
				buildShoppingCart( {
					responseCart: {
						products: [
							buildProduct( {
								meta: 'my-existing-domain.com',
								product_slug: 'domain',
								is_domain_registration: true,
							} ),
						],
					},
					replaceProductsInCart,
				} )
			);

			const onContinue = vi.fn();

			const { result } = renderHookWithProvider( () =>
				useWPCOMDomainSearchProps( {
					...defaultProps,
					events: { ...defaultProps.events, onContinue },
				} )
			);

			await result.current.cart.onAddBundle?.( bundle );

			expect( replaceProductsInCart ).toHaveBeenCalledTimes( 1 );
			expect( replaceProductsInCart ).toHaveBeenCalledWith( [
				{
					product_slug: 'domain_reg',
					meta: 'example.com',
					extra: {
						privacy_available: true,
						privacy: true,
						flow_name: 'flow-name',
						domain_bundle_group_id: 'server-issued-group-id',
						domain_bundle_role: 'primary',
						expected_bundle_size: '2',
					},
				},
				{
					product_slug: 'dotnet_domain',
					meta: 'example.net',
					extra: {
						flow_name: 'flow-name',
						domain_bundle_group_id: 'server-issued-group-id',
						domain_bundle_role: 'companion',
						expected_bundle_size: '2',
					},
				},
				expect.objectContaining( { meta: 'my-existing-domain.com', product_slug: 'domain' } ),
			] );

			expect( onContinue ).not.toHaveBeenCalled();
		} );

		it( 'drops a standalone copy of a bundle member so the bundle-tagged product wins', async () => {
			const replaceProductsInCart = vi.fn().mockResolvedValue( {
				products: [
					{
						meta: 'example.com',
						product_slug: 'domain_reg',
						extra: { domain_bundle_group_id: 'server-issued-group-id' },
					},
					{
						meta: 'example.net',
						product_slug: 'dotnet_domain',
						extra: { domain_bundle_group_id: 'server-issued-group-id' },
					},
				],
			} );

			mockUseShoppingCart.mockReturnValue(
				buildShoppingCart( {
					responseCart: {
						products: [
							// Already in the cart as a standalone registration; the
							// backend dedupe keeps the last occurrence, so passing this
							// through would strip the bundle extras from the member.
							buildProduct( {
								meta: 'example.com',
								product_slug: 'domain_reg',
								is_domain_registration: true,
							} ),
							buildProduct( {
								meta: 'my-existing-domain.com',
								product_slug: 'domain',
								is_domain_registration: true,
							} ),
						],
					},
					replaceProductsInCart,
				} )
			);

			const { result } = renderHookWithProvider( () => useWPCOMDomainSearchProps( defaultProps ) );

			await result.current.cart.onAddBundle?.( bundle );

			expect( replaceProductsInCart ).toHaveBeenCalledWith( [
				expect.objectContaining( {
					meta: 'example.com',
					extra: expect.objectContaining( { domain_bundle_group_id: 'server-issued-group-id' } ),
				} ),
				expect.objectContaining( { meta: 'example.net' } ),
				expect.objectContaining( { meta: 'my-existing-domain.com' } ),
			] );
		} );

		it( 'keeps the other domains of a bundle that loses a member to the new bundle as standalone domains', async () => {
			const replaceProductsInCart = vi.fn().mockResolvedValue( { products: [] } );
			const otherBundleExtra = {
				domain_bundle_group_id: 'other-group-id',
				domain_bundle_role: 'companion' as const,
				domain_bundle_discount_percent: '50',
				expected_bundle_size: '2',
			};

			mockUseShoppingCart.mockReturnValue(
				buildShoppingCart( {
					responseCart: {
						products: [
							buildProduct( {
								meta: 'example.org',
								product_slug: 'domain_reg',
								is_domain_registration: true,
								extra: {
									...otherBundleExtra,
									domain_bundle_role: 'primary',
									source: 'domain-search',
								},
							} ),
							buildProduct( {
								meta: 'example.net',
								product_slug: 'dotnet_domain',
								is_domain_registration: true,
								extra: otherBundleExtra,
							} ),
						],
					},
					replaceProductsInCart,
				} )
			);

			const { result } = renderHookWithProvider( () => useWPCOMDomainSearchProps( defaultProps ) );

			await result.current.cart.onAddBundle?.( bundle ).catch( () => {} );

			const products = replaceProductsInCart.mock.calls[ 0 ][ 0 ];
			expect( products ).toHaveLength( 3 );
			expect( products[ 1 ].extra ).toEqual(
				expect.objectContaining( { domain_bundle_group_id: 'server-issued-group-id' } )
			);
			expect( products[ 2 ] ).toEqual(
				expect.objectContaining( { meta: 'example.org', extra: { source: 'domain-search' } } )
			);
		} );

		it( 'calls onContinue with the bundle items if flowAllowsMultipleDomainsInCart is false', async () => {
			const bundleCartProducts = [
				{
					meta: 'example.com',
					product_slug: 'domain_reg',
					extra: { domain_bundle_group_id: 'server-issued-group-id' },
				},
				{
					meta: 'example.net',
					product_slug: 'dotnet_domain',
					extra: { domain_bundle_group_id: 'server-issued-group-id' },
				},
			];
			const replaceProductsInCart = vi.fn().mockResolvedValue( {
				products: [ ...bundleCartProducts, { meta: 'unrelated.com', product_slug: 'domain' } ],
			} );

			mockUseShoppingCart.mockReturnValue( buildShoppingCart( { replaceProductsInCart } ) );

			const onContinue = vi.fn();

			const { result } = renderHookWithProvider( () =>
				useWPCOMDomainSearchProps( {
					...defaultProps,
					flowAllowsMultipleDomainsInCart: false,
					events: { ...defaultProps.events, onContinue },
				} )
			);

			await result.current.cart.onAddBundle?.( bundle );

			expect( onContinue ).toHaveBeenCalledWith( bundleCartProducts );
		} );

		it( 'throws and does not call onContinue when the synced cart comes back without the full bundle', async () => {
			// The backend all-or-nothing invariant strips an incomplete bundle
			// group from the cart silently, so the replace resolves without the
			// bundle members rather than rejecting.
			const replaceProductsInCart = vi.fn().mockResolvedValue( {
				products: [ { meta: 'unrelated.com', product_slug: 'domain' } ],
			} );

			mockUseShoppingCart.mockReturnValue( buildShoppingCart( { replaceProductsInCart } ) );

			const onContinue = vi.fn();

			const { result } = renderHookWithProvider( () =>
				useWPCOMDomainSearchProps( {
					...defaultProps,
					flowAllowsMultipleDomainsInCart: false,
					events: { ...defaultProps.events, onContinue },
				} )
			);

			await expect( result.current.cart.onAddBundle?.( bundle ) ).rejects.toMatchObject( {
				message: 'The domain bundle could not be added to the cart.',
				code: 'domain_bundle_unavailable',
			} );

			expect( onContinue ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'bundle grouping', () => {
		const buildBundleCartProducts = () => [
			buildProduct( {
				uuid: 'bundle-com',
				product_slug: 'dotcom_domain',
				meta: 'my-bundle.com',
				is_domain_registration: true,
				item_original_cost_integer: 13_00,
				item_original_subtotal_integer: 13_00,
				item_subtotal_integer: 13_00,
				extra: {
					domain_bundle_group_id: 'v1.test.deadbeef',
					domain_bundle_role: 'primary',
				},
			} ),
			buildProduct( {
				uuid: 'bundle-net',
				product_slug: 'dotnet_domain',
				meta: 'my-bundle.net',
				is_domain_registration: true,
				item_original_cost_integer: 18_00,
				item_original_subtotal_integer: 18_00,
				item_subtotal_integer: 18_00,
				extra: {
					domain_bundle_group_id: 'v1.test.deadbeef',
					domain_bundle_role: 'companion',
				},
			} ),
		];

		it( 'attaches the bundle group id and the summed group price to every bundle member', () => {
			mockUseShoppingCart.mockReturnValue(
				buildShoppingCart( {
					responseCart: {
						products: [
							...buildBundleCartProducts(),
							buildProduct( {
								uuid: 'standalone',
								product_slug: 'dotorg_domain',
								meta: 'my-standalone.org',
								is_domain_registration: true,
								item_original_cost_integer: 10_00,
								item_original_subtotal_integer: 10_00,
								item_subtotal_integer: 10_00,
							} ),
						],
					},
				} )
			);

			const { result } = renderHookWithProvider( () => useWPCOMDomainSearchProps( defaultProps ) );

			expect( result.current.cart.items ).toEqual( [
				expect.objectContaining( {
					uuid: 'bundle-net',
					bundle: { groupId: 'v1.test.deadbeef', price: '$31', isPrimary: false },
				} ),
				expect.objectContaining( {
					uuid: 'bundle-com',
					bundle: { groupId: 'v1.test.deadbeef', price: '$31', isPrimary: true },
				} ),
				expect.objectContaining( { uuid: 'standalone', bundle: undefined } ),
			] );
		} );

		it( 'removes every member of the bundle, and nothing else, in a single cart call', async () => {
			const replaceProductsInCart = vi.fn().mockResolvedValue( { products: [] } );

			const standaloneProduct = buildProduct( {
				uuid: 'standalone',
				product_slug: 'dotorg_domain',
				meta: 'my-standalone.org',
				is_domain_registration: true,
			} );

			mockUseShoppingCart.mockReturnValue(
				buildShoppingCart( {
					responseCart: {
						products: [ ...buildBundleCartProducts(), standaloneProduct ],
					},
					replaceProductsInCart,
				} )
			);

			const { result } = renderHookWithProvider( () => useWPCOMDomainSearchProps( defaultProps ) );

			await result.current.cart.onRemoveBundle?.( 'v1.test.deadbeef' );

			expect( replaceProductsInCart ).toHaveBeenCalledTimes( 1 );
			expect( replaceProductsInCart ).toHaveBeenCalledWith( [ standaloneProduct ] );
		} );
	} );

	describe( 'showBundleSuggestions', () => {
		it( 'is enabled for a regular flow when the domain-bundling flag is on', () => {
			mockUseShoppingCart.mockReturnValue( buildShoppingCart() );

			const { result } = renderHookWithProvider( () => useWPCOMDomainSearchProps( defaultProps ) );

			expect( result.current.config.showBundleSuggestions ).toBe( true );
		} );

		it.each( [ HUNDRED_YEAR_PLAN_FLOW, HUNDRED_YEAR_DOMAIN_FLOW, DOMAIN_FOR_GRAVATAR_FLOW ] )(
			'is disabled for the %s flow',
			( flowName ) => {
				mockUseShoppingCart.mockReturnValue( buildShoppingCart() );

				const { result } = renderHookWithProvider( () =>
					useWPCOMDomainSearchProps( { ...defaultProps, flowName } )
				);

				expect( result.current.config.showBundleSuggestions ).toBe( false );
			}
		);
	} );

	it( 'prepends products in the cart when adding a new domain', async () => {
		const replaceProductsInCart = vi.fn();

		mockUseShoppingCart.mockReturnValue(
			buildShoppingCart( {
				responseCart: {
					products: [
						buildProduct( {
							meta: 'my-existing-domain.com',
							product_slug: 'domain',
							is_domain_registration: true,
						} ),
					],
				},
				replaceProductsInCart,
			} )
		);

		const onContinue = vi.fn();

		const { result } = renderHookWithProvider( () =>
			useWPCOMDomainSearchProps( {
				...defaultProps,
				events: { ...defaultProps.events, onContinue },
			} )
		);

		await result.current.cart.onAddItem( {
			domain_name: 'my-domain.com',
			product_slug: 'domain',
			supports_privacy: false,
		} );

		expect( replaceProductsInCart ).toHaveBeenCalledWith( [
			expect.objectContaining( {
				meta: 'my-domain.com',
				product_slug: 'domain',
				extra: { flow_name: 'flow-name' },
			} ),
			expect.objectContaining( { meta: 'my-existing-domain.com', product_slug: 'domain' } ),
		] );
	} );

	it( 'calls both analytics and external events', () => {
		const onExternalDomainClick = vi.fn();

		const { result } = renderHookWithProvider( () =>
			useWPCOMDomainSearchProps( {
				...defaultProps,
				events: {
					...defaultProps.events,
					onExternalDomainClick,
				},
			} )
		);

		result.current.events.onExternalDomainClick( 'my-domain.com' );

		expect( onExternalDomainClick ).toHaveBeenCalledWith( 'my-domain.com' );

		expect( recordUseYourDomainButtonClick ).toHaveBeenCalledWith(
			'analytics-section',
			null,
			'flow-name'
		);
	} );

	it( 'calls the submit button tracking when onSubmitButtonClick is invoked', () => {
		const onSubmitButtonClick = vi.fn();

		const { result } = renderHookWithProvider( () =>
			useWPCOMDomainSearchProps( {
				...defaultProps,
				events: {
					...defaultProps.events,
					onSubmitButtonClick,
				},
			} )
		);

		result.current.events.onSubmitButtonClick( 'my-domain.com' );

		expect( onSubmitButtonClick ).toHaveBeenCalledWith( 'my-domain.com' );

		expect( recordSearchFormSubmitButtonClick ).toHaveBeenCalledWith(
			'my-domain.com',
			'analytics-section',
			'flow-name'
		);
	} );
} );
