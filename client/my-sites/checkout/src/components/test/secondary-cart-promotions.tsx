/**
 * @vitest-environment jsdom
 */
// @ts-nocheck - TODO: Fix TypeScript issues

import { normalizePurchase, type Product } from '@automattic/api-core';
import { productsQuery, siteByIdQuery, sitePurchasesQuery } from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { checkoutTheme } from '@automattic/composite-checkout';
import { ShoppingCartProvider, createShoppingCartManagerClient } from '@automattic/shopping-cart';
import { ThemeProvider } from '@emotion/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { Provider as ReduxProvider } from 'react-redux';
import { createStore, applyMiddleware } from 'redux';
import { thunk } from 'redux-thunk';
import { type Mock, vi } from 'vitest';
import {
	createTestSite,
	mockGetCartEndpointWith,
	mockSetCartEndpointWith,
} from 'calypso/my-sites/checkout/src/test/util';
import { CheckoutHostProvider } from '../../hooks/use-checkout-host';
import SecondaryCartPromotions from '../secondary-cart-promotions';
import { responseCartWithRenewal, storeData } from './lib/fixtures';

const mockConfig = config as unknown as { isEnabled: Mock };
vi.mock( '@automattic/calypso-config', () => {
	const mock = () => '';
	mock.isEnabled = vi.fn();
	return { ...mock, default: mock };
} );

const products: Record< string, Product > = {
	'personal-bundle': {
		available: true,
		combined_cost_display: '10',
		cost: 10,
		cost_smallest_unit: 1000,
		currency_code: 'USD',
		description: 'Personal',
		is_domain_registration: false,
		price_tier_list: [],
		price_tier_slug: '',
		price_tier_usage_quantity: null,
		price_tiers: '',
		product_id: 1234,
		product_name: 'Personal',
		product_slug: 'personal-bundle',
		product_type: 'something',
	},
};

const freePlan = { product_slug: 'free_plan', is_free: true, expired: false };
const CART_SITE_ID = 456;

function seedSitePurchases( queryClient, siteId ) {
	// The fixture holds the API's raw response, so run it through the same
	// normalization the fetcher applies before the component sees it.
	queryClient.setQueryData(
		sitePurchasesQuery( siteId ).queryKey,
		storeData().purchases.data.map( normalizePurchase )
	);
}

function createSeededQueryClient( sitePlan = freePlan ) {
	const queryClient = new QueryClient( { defaultOptions: { queries: { staleTime: Infinity } } } );
	const { ui } = storeData();
	queryClient.setQueryData(
		siteByIdQuery( ui.selectedSiteId ).queryKey,
		createTestSite( { ID: ui.selectedSiteId, plan: sitePlan } )
	);
	seedSitePurchases( queryClient, ui.selectedSiteId );
	queryClient.setQueryData( productsQuery().queryKey, products );
	return queryClient;
}

function createQueryClientWithCartPurchases() {
	const queryClient = createSeededQueryClient();
	seedSitePurchases( queryClient, CART_SITE_ID );
	return queryClient;
}

function createQueryClientWithCartSite() {
	const queryClient = createQueryClientWithCartPurchases();
	queryClient.setQueryData(
		siteByIdQuery( CART_SITE_ID ).queryKey,
		createTestSite( {
			ID: CART_SITE_ID,
			slug: 'cart-site.example',
			URL: 'https://cart-site.example',
		} )
	);
	return queryClient;
}

function expectSiteNeverFetched( queryClient, siteId ) {
	const state = queryClient.getQueryState( siteByIdQuery( siteId ).queryKey );
	expect( state?.fetchStatus ?? 'idle' ).toBe( 'idle' );
	expect( state?.fetchFailureCount ?? 0 ).toBe( 0 );
	expect( state?.dataUpdatedAt ?? 0 ).toBe( 0 );
}

const storeDataWithoutSelectedSite = () => ( { ...storeData(), ui: { selectedSiteId: null } } );

function TestWrapper( {
	children,
	initialCart,
	sitePlan = undefined,
	reducer = storeData,
	queryClient: initialQueryClient,
} ) {
	const [ reduxStore ] = useState( () => applyMiddleware( thunk )( createStore )( reducer ) );
	const selectedSiteId = reduxStore.getState().ui.selectedSiteId;
	const [ queryClient ] = useState(
		() => initialQueryClient ?? createSeededQueryClient( sitePlan )
	);
	const mockSetCartEndpoint = mockSetCartEndpointWith( {
		currency: initialCart.currency,
		locale: initialCart.locale,
	} );
	const managerClient = createShoppingCartManagerClient( {
		getCart: mockGetCartEndpointWith( initialCart ),
		setCart: mockSetCartEndpoint,
	} );
	return (
		<ReduxProvider store={ reduxStore }>
			<QueryClientProvider client={ queryClient }>
				<ShoppingCartProvider managerClient={ managerClient }>
					<CheckoutHostProvider
						cartKey={ 123 }
						siteId={ selectedSiteId }
						user={ null }
						sitelessCheckoutType={ undefined }
						isGiftPurchase={ false }
						isAgencyPurchase={ false }
						getCheckoutUrl={ () => window.location.href }
						pendingPageOrigin={ null }
						signupFlow={ null }
						onLeave={ () => {} }
						logOut={ () => {} }
						onQuantityChange={ () => {} }
						notices={ { showNotice: () => {}, removeNotice: () => {} } }
					>
						<ThemeProvider theme={ checkoutTheme }>{ children }</ThemeProvider>
					</CheckoutHostProvider>
				</ShoppingCartProvider>
			</QueryClientProvider>
		</ReduxProvider>
	);
}

describe( 'SecondaryCartPromotions', () => {
	afterEach( () => {
		mockConfig.isEnabled.mockRestore();
	} );

	describe( 'UpcomingRenewalsReminder', () => {
		describe( 'when there is a renewal in the cart and the feature flag is enabled', () => {
			beforeEach( () => {
				mockConfig.isEnabled.mockImplementation(
					( flag ) => flag === 'upgrades/upcoming-renewals-notices'
				);
			} );

			test( 'displays the upcoming renewals reminder', async () => {
				render(
					<TestWrapper initialCart={ responseCartWithRenewal }>
						<SecondaryCartPromotions
							responseCart={ responseCartWithRenewal }
							addItemToCart={ vi.fn() }
							isPurchaseRenewal
						/>
					</TestWrapper>
				);
				expect( await screen.findByText( 'Renew your products together' ) ).toBeInTheDocument();
				expect( await screen.findByText( 'Renew all' ) ).toBeInTheDocument();
			} );

			test( 'adds the items to the cart when "Renew all" is clicked', async () => {
				const mockAddItemToCart = vi.fn();
				render(
					<TestWrapper initialCart={ responseCartWithRenewal }>
						<SecondaryCartPromotions
							responseCart={ responseCartWithRenewal }
							addItemToCart={ mockAddItemToCart }
							isPurchaseRenewal
						/>
					</TestWrapper>
				);
				await userEvent.click( await screen.findByText( 'Renew all' ) );
				expect( mockAddItemToCart ).toHaveBeenCalledTimes( 2 );
				expect( mockAddItemToCart ).toHaveBeenCalledWith(
					expect.objectContaining( {
						product_slug: 'personal-bundle',
						extra: expect.objectContaining( { purchaseId: 1 } ),
					} )
				);
				expect( mockAddItemToCart ).toHaveBeenCalledWith(
					expect.objectContaining( {
						product_slug: 'dotlive_domain',
						extra: expect.objectContaining( { purchaseId: 2 } ),
					} )
				);
			} );

			test( 'uses the selected site over the cart site', async () => {
				const queryClient = createSeededQueryClient();
				const cart = { ...responseCartWithRenewal, blog_id: CART_SITE_ID };
				render(
					<TestWrapper initialCart={ cart } queryClient={ queryClient }>
						<SecondaryCartPromotions
							responseCart={ cart }
							addItemToCart={ vi.fn() }
							isPurchaseRenewal
						/>
					</TestWrapper>
				);
				expect( await screen.findByText( 'Renew your products together' ) ).toBeVisible();
				expectSiteNeverFetched( queryClient, CART_SITE_ID );
			} );

			describe( 'when no site is selected', () => {
				test( 'displays the reminder for the cart site', async () => {
					const cart = { ...responseCartWithRenewal, blog_id: CART_SITE_ID };
					render(
						<TestWrapper
							initialCart={ cart }
							reducer={ storeDataWithoutSelectedSite }
							queryClient={ createQueryClientWithCartSite() }
						>
							<SecondaryCartPromotions
								responseCart={ cart }
								addItemToCart={ vi.fn() }
								isPurchaseRenewal
							/>
						</TestWrapper>
					);
					expect( await screen.findByText( 'Renew your products together' ) ).toBeVisible();
					expect( screen.getByText( /for cart-site\.example that are available/ ) ).toBeVisible();
				} );

				test( 'hides the reminder for a siteless cart', async () => {
					const queryClient = createSeededQueryClient();
					const cart = { ...responseCartWithRenewal, blog_id: 0 };
					render(
						<TestWrapper
							initialCart={ cart }
							reducer={ storeDataWithoutSelectedSite }
							queryClient={ queryClient }
						>
							<SecondaryCartPromotions
								responseCart={ cart }
								addItemToCart={ vi.fn() }
								isPurchaseRenewal
							/>
						</TestWrapper>
					);
					await expect( screen.findByText( 'Renew your products together' ) ).toNeverAppear();
					expectSiteNeverFetched( queryClient, 0 );
				} );

				test( 'hides the reminder when the cart site fails to load', async () => {
					const cart = { ...responseCartWithRenewal, blog_id: CART_SITE_ID };
					render(
						<TestWrapper
							initialCart={ cart }
							reducer={ storeDataWithoutSelectedSite }
							queryClient={ createQueryClientWithCartPurchases() }
						>
							<SecondaryCartPromotions
								responseCart={ cart }
								addItemToCart={ vi.fn() }
								isPurchaseRenewal
							/>
						</TestWrapper>
					);
					await expect( screen.findByText( 'Renew your products together' ) ).toNeverAppear();
				} );
			} );
		} );

		describe( 'when there is a renewal in the cart and the feature flag is disabled', () => {
			test( 'does not display the upcoming renewals reminder', async () => {
				render(
					<TestWrapper initialCart={ responseCartWithRenewal }>
						<SecondaryCartPromotions
							responseCart={ responseCartWithRenewal }
							addItemToCart={ vi.fn() }
						/>
					</TestWrapper>
				);
				await expect( screen.findByText( 'Renew your products together' ) ).toNeverAppear();
			} );
		} );
	} );

	describe( 'CartFreeUserPlanUpsell', () => {
		describe( 'when there is a domain in the cart for a site without a paid plan', () => {
			test( 'displays the free user plan upsell component', async () => {
				render(
					<TestWrapper initialCart={ responseCartWithRenewal }>
						<SecondaryCartPromotions
							responseCart={ responseCartWithRenewal }
							addItemToCart={ vi.fn() }
						/>
					</TestWrapper>
				);
				expect( await screen.findByText( 'Upgrade and save' ) ).toBeInTheDocument();
				expect( await screen.findByText( 'Add to cart' ) ).toBeInTheDocument();
			} );

			test( 'adds the plan to the cart when "Add to cart" is clicked', async () => {
				const mockAddItemToCart = vi.fn();
				render(
					<TestWrapper initialCart={ responseCartWithRenewal }>
						<SecondaryCartPromotions
							responseCart={ responseCartWithRenewal }
							addItemToCart={ mockAddItemToCart }
						/>
					</TestWrapper>
				);
				await userEvent.click( await screen.findByText( 'Add to cart' ) );
				expect( mockAddItemToCart ).toHaveBeenCalledTimes( 1 );
				expect( mockAddItemToCart ).toHaveBeenCalledWith( {
					product_slug: 'personal-bundle',
				} );
			} );
		} );

		describe( 'when the site has a paid plan', () => {
			test( 'does not display the free user plan upsell component', async () => {
				render(
					<TestWrapper
						initialCart={ responseCartWithRenewal }
						sitePlan={ { product_slug: 'personal-bundle', is_free: false, expired: false } }
					>
						<SecondaryCartPromotions
							responseCart={ responseCartWithRenewal }
							addItemToCart={ vi.fn() }
						/>
					</TestWrapper>
				);
				await expect( screen.findByText( 'Upgrade and save' ) ).toNeverAppear();
			} );
		} );
	} );
} );
