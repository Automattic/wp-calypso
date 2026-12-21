/**
 * @vitest-environment jsdom
 */
import config from '@automattic/calypso-config';
import { createShoppingCartManagerClient } from '@automattic/shopping-cart';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useViewportMatch } from '@wordpress/compose';
import { vi } from 'vitest';
import { readDomainSignupCart, saveDomainSignupCart } from 'calypso/lib/domain-signup-cart';
import { resetCheckoutStores } from '../../../lib/checkout-stores';
import {
	countryList,
	domainProduct,
	getActivePersonalPlanDataForType,
	getBasicCart,
	mockGetPaymentMethodsEndpoint,
	mockGetSiteDomainsEndpoint,
	mockGetSupportedCountriesEndpoint,
	mockGetVatInfoEndpoint,
	mockLogStashEndpoint,
	mockMatchMediaOnWindow,
	mockPayPalConfigurationEndpoint,
	planWithoutDomain,
} from '../../../test/util';
import { MockCheckout } from '../../../test/util/mock-checkout';
import type { CheckoutRedesignVariant } from '../variant';
import type { User } from '@automattic/api-core';
import type {
	ResponseCartProductVariant,
	SetCart,
	ShoppingCartManagerClient,
	SitelessCheckoutType,
} from '@automattic/shopping-cart';
import type { ComponentType, ReactNode } from 'react';

vi.mock( 'calypso/state/sites/plans/selectors/get-plans-by-site', () => ( {
	getPlansBySiteId: () => ( { data: getActivePersonalPlanDataForType( 'yearly' ) } ),
} ) );
vi.mock( 'calypso/lib/analytics/utils/refresh-country-code-cookie-gdpr' );
vi.mock( 'calypso/lib/navigate' );
vi.mock( 'calypso/blocks/login/blackbox-challenge', () => ( { default: () => null } ) );
vi.mock( '../cart-cards/domain-search-row', () => ( { DomainSearchRow: () => null } ) );

const ViewportWidthProvider = (
	useViewportMatch as unknown as {
		__experimentalWidthProvider: ComponentType< { value: number; children: ReactNode } >;
	}
 ).__experimentalWidthProvider;

/** The whole checkout in an arm, and where its cart cards are. */
async function renderArm(
	variant: CheckoutRedesignVariant,
	width: number,
	sitelessCheckoutType?: SitelessCheckoutType
) {
	const isUnified = sitelessCheckoutType === 'unified';
	const { container } = render(
		<ViewportWidthProvider value={ width }>
			<MockCheckout
				initialCart={ { ...getBasicCart(), products: [ planWithoutDomain ] } }
				cartKey={ isUnified ? 'no-user' : undefined }
				useUndefinedSiteId={ isUnified }
				setCart={
					isUnified
						? async () => ( { ...getBasicCart(), products: [ planWithoutDomain ] } )
						: undefined
				}
				additionalProps={ {
					checkoutRedesignPreview: { variant, includeGiftsAndRenewals: false },
					sitelessCheckoutType,
					isLoggedOutCart: isUnified,
					productAliasFromUrl: isUnified ? 'personal' : undefined,
				} }
			/>
		</ViewportWidthProvider>
	);
	const cards = await waitFor( () => {
		const found = container.querySelectorAll( '.checkout-redesign-cart-cards' );
		expect( found.length ).toBeGreaterThan( 0 );
		return found;
	} );
	return {
		container,
		count: cards.length,
		isInSummary: !! cards[ 0 ]?.closest( '.checkout-sidebar-content' ),
		isInForm: !! cards[ 0 ]?.closest( '.checkout-main-content' ),
	};
}

describe( 'Where the cart cards go', () => {
	beforeEach( () => {
		resetCheckoutStores();
		window.sessionStorage.clear();
		const isEnabled = config.isEnabled;
		vi.spyOn( config, 'isEnabled' ).mockImplementation(
			( flag ) =>
				flag === 'checkout/redesign-2026' ||
				flag === 'checkout/single-page-signup' ||
				flag === 'checkout/single-page-signup-domains' ||
				isEnabled( flag )
		);
		mockGetSiteDomainsEndpoint( [] );
		mockGetPaymentMethodsEndpoint( [] );
		mockLogStashEndpoint();
		mockPayPalConfigurationEndpoint();
		mockGetVatInfoEndpoint( {} );
		mockGetSupportedCountriesEndpoint( countryList );
		mockMatchMediaOnWindow();
	} );

	afterEach( () => {
		vi.restoreAllMocks();
	} );

	it.each( [ true, false ] )(
		'shows single-page signup signed in or out (logged out = %s)',
		async ( loggedOut ) => {
			const setCart = vi.fn< SetCart >( async () => ( {
				...getBasicCart(),
				products: [ planWithoutDomain ],
			} ) );
			const { container } = render(
				<MockCheckout
					initialCart={ { ...getBasicCart(), products: [] } }
					useUndefinedSiteId
					cartKey={ loggedOut ? 'no-user' : 'no-site' }
					setCart={ setCart }
					additionalProps={ {
						checkoutRedesignPreview: {
							variant: 'single_page_signup',
							includeGiftsAndRenewals: false,
						},
						sitelessCheckoutType: 'unified',
						isLoggedOutCart: loggedOut,
						productAliasFromUrl: 'personal',
					} }
				/>
			);
			await waitFor( () =>
				expect(
					setCart.mock.calls.flatMap( ( [ , cart ] ) =>
						cart.products.map( ( product ) => product.product_slug )
					)
				).toContain( 'personal' )
			);
			await waitFor( () =>
				expect( container.querySelector( '.checkout-wrapper' ) ).toBeInTheDocument()
			);
			expect( container.querySelector( '.is-single-page-signup' ) ).toBeInTheDocument();
			expect( window.sessionStorage.getItem( 'checkout-redesign-signup-cart' ) ).toBeTruthy();
		}
	);
	it.each( [
		[ 'single_page_signup', 1280, true ],
		[ 'single_page_signup', 400, true ],
		[ 'faster_to_pay', 1280, false ],
	] as const )( 'loads %s at %ipx in its own layout: %s', async ( variant, width, isSignup ) => {
		const isUnified = variant === 'single_page_signup';
		// The cart never arrives, so the loading screen stays.
		const { container } = render(
			<ViewportWidthProvider value={ width }>
				<MockCheckout
					initialCart={ { ...getBasicCart(), products: [] } }
					useUndefinedSiteId={ isUnified }
					cartKey={ isUnified ? 'no-user' : undefined }
					setCart={ () => new Promise( () => {} ) }
					additionalProps={ {
						checkoutRedesignPreview: { variant, includeGiftsAndRenewals: false },
						sitelessCheckoutType: isUnified ? 'unified' : undefined,
						isLoggedOutCart: isUnified,
						productAliasFromUrl: 'personal',
					} }
				/>
			</ViewportWidthProvider>
		);
		const has = ( selector: string ) => !! container.querySelector( selector );
		expect( has( '.is-single-page-signup' ) ).toBe( isSignup );
		expect( has( '.checkout-main-content .checkout-redesign-loading' ) ).toBe( isSignup );
		expect( has( '.checkout-sidebar-content .checkout-redesign-loading' ) ).toBe( isSignup );
		expect( has( '.checkout__main-title' ) ).toBe( ! isSignup );
		expect( has( '.checkout-loading-sidebar' ) ).toBe( ! isSignup );
	} );

	it( 'is the summary in Variant 1, with no list of items beside them', async () => {
		const { container, ...cards } = await renderArm( 'faster_to_pay', 1280 );
		expect( cards ).toEqual( { count: 1, isInSummary: true, isInForm: false } );
		expect( container.querySelector( '.checkout-redesign-summary-rows' ) ).toBeNull();
		expect( container.querySelector( '.is-single-page-signup' ) ).toBeNull();
	} );

	it( 'is the form in single-page signup, with the items listed in the summary', async () => {
		const { container, ...cards } = await renderArm( 'single_page_signup', 1280, 'unified' );
		expect( cards ).toEqual( { count: 1, isInSummary: false, isInForm: true } );
		expect(
			container.querySelector( '.checkout-sidebar-content .checkout-redesign-summary-rows' )
		).toBeInTheDocument();
	} );

	it.each( [
		[ 'faster_to_pay', undefined, '.checkout-main-content', '.checkout-sidebar-content' ],
		[ 'single_page_signup', 'unified', '.checkout-sidebar-content', '.checkout-main-content' ],
	] as const )(
		'has Pay and the legal text once in %s, in its own column',
		async ( variant, sitelessCheckoutType, column, otherColumn ) => {
			const { container } = await renderArm( variant, 1280, sitelessCheckoutType );
			const pay = '.checkout-steps__submit-button-wrapper';
			const legal = '.checkout-pay-button-footer';
			await waitFor( () =>
				expect( container.querySelectorAll( `${ column } ${ pay }` ) ).toHaveLength( 1 )
			);
			expect( container.querySelectorAll( `${ column } ${ legal }` ) ).toHaveLength( 1 );
			expect( container.querySelector( `${ otherColumn } ${ pay }` ) ).toBeNull();
			expect( container.querySelector( `${ otherColumn } ${ legal }` ) ).toBeNull();
		}
	);

	it.each( [
		[ 'faster_to_pay', undefined ],
		[ 'single_page_signup', 'unified' ],
	] as const )(
		'is above the form on a phone in %s, under the folded summary',
		async ( variant, sitelessCheckoutType ) => {
			const { container, count } = await renderArm( variant, 400, sitelessCheckoutType );
			expect( count ).toBe( 1 );
			expect(
				container.querySelector( '.checkout-redesign-phone-cards .checkout-redesign-cart-cards' )
			).toBeInTheDocument();
			expect( container.querySelector( '.checkout-redesign-summary-rows' ) ).toBeNull();
		}
	);

	describe( 'in domain signup, which has no plan', () => {
		const domains = [ domainProduct, { ...domainProduct, meta: 'bar.cash' } ];
		const domainCart = { ...getBasicCart(), products: domains };

		function renderDomainSignup( {
			width,
			isSignedIn,
			setCart = async () => domainCart,
			onLeave,
			managerClient,
		}: {
			width: number;
			isSignedIn: boolean;
			setCart?: SetCart;
			onLeave?: () => void;
			managerClient?: ShoppingCartManagerClient;
		} ) {
			return render(
				<ViewportWidthProvider value={ width }>
					<MockCheckout
						// Left over in the account from another visit.
						initialCart={ { ...getBasicCart(), products: [ planWithoutDomain ] } }
						managerClient={ managerClient }
						cartKey={ isSignedIn ? 'no-site' : 'no-user' }
						user={ isSignedIn ? ( { ID: 1, email: 'buyer@example.com' } as User ) : null }
						useUndefinedSiteId
						setCart={ setCart }
						additionalProps={ {
							siteSlug: undefined,
							checkoutRedesignPreview: {
								variant: 'single_page_signup_domains',
								includeGiftsAndRenewals: false,
							},
							sitelessCheckoutType: 'domainonly',
							isLoggedOutCart: ! isSignedIn,
							...( onLeave && { onLeave } ),
						} }
					/>
				</ViewportWidthProvider>
			);
		}

		const arrivals = [
			[ 1280, false ],
			[ 1280, true ],
			[ 400, false ],
			[ 400, true ],
		] as const;

		it.each( arrivals )(
			'shows every domain and one Pay at %ipx (signed in = %s)',
			async ( width, isSignedIn ) => {
				saveDomainSignupCart( domains );
				const setCart = vi.fn< SetCart >( async () => domainCart );
				const { container } = renderDomainSignup( { width, isSignedIn, setCart } );

				const cards = await waitFor( () => {
					const found = container.querySelector< HTMLElement >( '.checkout-redesign-cart-cards' );
					expect( found ).toBeInTheDocument();
					return found as HTMLElement;
				} );
				expect( container.querySelector( '.is-domain-signup' ) ).toBeInTheDocument();
				expect( container.querySelectorAll( '.checkout-redesign-cart-cards' ) ).toHaveLength( 1 );
				expect( within( cards ).getByRole( 'heading', { name: 'Your domains' } ) ).toBeVisible();
				for ( const { meta } of domains ) {
					expect( within( cards ).getByText( meta ) ).toBeVisible();
				}
				expect(
					cards.closest(
						width > 1000 ? '.checkout-main-content' : '.checkout-redesign-phone-cards'
					)
				).toBeInTheDocument();
				await waitFor( () =>
					expect(
						container.querySelectorAll( '.checkout-steps__submit-button-wrapper' )
					).toHaveLength( 1 )
				);
				expect( screen.queryByText( /your plan/i ) ).not.toBeInTheDocument();
				const legal = container.querySelector( '.checkout-pay-button-footer' );
				expect( legal ).toHaveTextContent( /By purchasing, you/ );
				expect( /you create a WordPress.com account/.test( legal?.textContent ?? '' ) ).toBe(
					! isSignedIn
				);

				const sentProducts = setCart.mock.calls.flatMap( ( [ , cart ] ) => cart.products );
				expect( new Set( sentProducts.map( ( { meta } ) => meta ) ) ).toEqual(
					new Set( domains.map( ( { meta } ) => meta ) )
				);
				expect( readDomainSignupCart()?.products ).toHaveLength( 2 );
			}
		);

		it( 'loads without a plan’s place', () => {
			saveDomainSignupCart( domains );
			const { container } = renderDomainSignup( {
				width: 1280,
				isSignedIn: false,
				setCart: () => new Promise( () => {} ),
			} );
			expect( container.querySelector( '.is-domain-signup' ) ).toBeInTheDocument();
			expect( container.querySelector( '.checkout-redesign-loading' ) ).toBeInTheDocument();
			expect( container.querySelector( '.checkout-redesign-loading__terms' ) ).toBeNull();
		} );

		it.each( [ 1280, 400 ] )(
			'leaves an already signed-in buyer on the existing checkout at %ipx',
			async ( width ) => {
				window.localStorage.setItem( 'shoppingCart', JSON.stringify( [ planWithoutDomain ] ) );
				const { container } = renderDomainSignup( {
					width,
					isSignedIn: true,
					setCart: async () => ( { ...getBasicCart(), products: [ planWithoutDomain ] } ),
				} );
				expect(
					await screen.findByText( planWithoutDomain.product_name, {
						selector: '.checkout-line-item__title',
					} )
				).toBeVisible();
				expect( container.querySelector( '.is-domain-signup' ) ).toBeNull();
				expect( screen.queryByText( 'You have no items in your cart' ) ).not.toBeInTheDocument();
				window.localStorage.removeItem( 'shoppingCart' );
			}
		);

		it.each( [ 1280, 400 ] )(
			'leads back to the search when nothing was handed over, at %ipx',
			async ( width ) => {
				const onLeave = vi.fn();
				const setCart = vi.fn< SetCart >( async () => domainCart );
				renderDomainSignup( { width, isSignedIn: false, setCart, onLeave } );

				expect( await screen.findByText( 'You have no items in your cart' ) ).toBeVisible();
				await userEvent.click( screen.getByRole( 'button', { name: 'Go back' } ) );
				expect( onLeave ).toHaveBeenCalledTimes( 1 );
				expect( screen.queryByText( planWithoutDomain.product_name ) ).not.toBeInTheDocument();
				expect( setCart ).not.toHaveBeenCalled();
			}
		);

		it( 'doesn’t save an older domain in the cart when nothing was handed over', async () => {
			// The signed-out cart only lives in memory, so it's from earlier in this visit.
			const managerClient = createShoppingCartManagerClient( {
				getCart: async () => getBasicCart(),
				setCart: async () => ( { ...domainCart, cart_key: 'no-user' } ),
			} );
			await managerClient.forCartKey( 'no-user' ).actions.addProductsToCart( [ domainProduct ] );
			const save = vi.spyOn( Storage.prototype, 'setItem' );
			renderDomainSignup( { width: 1280, isSignedIn: false, managerClient } );

			expect( await screen.findByText( 'You have no items in your cart' ) ).toBeVisible();
			// Long enough for checkout to settle, which is when it saves the cart.
			await act( () => new Promise( ( resolve ) => setTimeout( resolve, 200 ) ) );
			expect( save ).not.toHaveBeenCalledWith( 'checkout-domain-signup-cart', expect.anything() );
			expect( readDomainSignupCart() ).toBeUndefined();
		} );

		const bundle = [ 'example.com', 'example.net', 'example.blog' ].map( ( meta, index ) => ( {
			...domainProduct,
			cart_item_id: meta,
			meta,
			item_original_cost_integer: 2000,
			item_original_subtotal_integer: 2000,
			item_subtotal_integer: 500,
			extra: {
				domain_bundle_group_id: 'bundle-1',
				domain_bundle_role: index === 0 ? ( 'primary' as const ) : ( 'companion' as const ),
				expected_bundle_size: '3',
			},
		} ) );
		const cartProducts = [ ...bundle, domainProduct ];

		it.each( [ 1280, 400 ] )(
			'shows a domain bundle as one row, removed as a whole, at %ipx',
			async ( width ) => {
				saveDomainSignupCart( cartProducts );
				const setCart = vi.fn< SetCart >( async ( _, { products } ) => ( {
					...getBasicCart(),
					products: cartProducts.filter( ( { meta } ) =>
						products.some( ( product ) => product.meta === meta )
					),
				} ) );
				const { container } = renderDomainSignup( { width, isSignedIn: false, setCart } );

				const title = await waitFor( () => {
					const found = container.querySelector< HTMLElement >( '.checkout-redesign-cart-cards' );
					return within( found as HTMLElement ).getByText( 'Domain Bundle' );
				} );
				const row = title.closest( '.checkout-redesign-cart-cards__item' ) as HTMLElement;
				const cards = row.closest( '.checkout-redesign-cart-cards' ) as HTMLElement;
				for ( const { meta } of bundle ) {
					expect( within( row ).getByText( meta ) ).toBeVisible();
				}
				expect( row ).toHaveTextContent( /R\$\s?60.*R\$\s?15/ );
				expect( row ).toHaveTextContent( /Renews at R\$\s?60\/year/ );
				expect( within( row ).queryByRole( 'combobox' ) ).not.toBeInTheDocument();
				expect( within( cards ).getByText( 'foo.cash' ) ).toBeVisible();
				expect( within( cards ).getByRole( 'heading', { name: 'Your domains' } ) ).toBeVisible();
				await userEvent.click(
					within( row ).getByRole( 'button', { name: 'Remove Domain Bundle' } )
				);
				const dialog = await screen.findByRole( 'dialog', { name: 'Remove domain bundle' } );
				expect( dialog ).toHaveTextContent( 'will remove all 3 domains from your cart' );
				await userEvent.click( within( dialog ).getByRole( 'button', { name: 'Remove' } ) );
				await waitFor( () =>
					expect( screen.queryByText( 'Domain Bundle' ) ).not.toBeInTheDocument()
				);
				expect( within( cards ).getByText( 'foo.cash' ) ).toBeVisible();
				// The cart was never left with part of the bundle.
				expect(
					new Set( setCart.mock.calls.map( ( [ , cart ] ) => cart.products.length ) )
				).toEqual( new Set( [ 4, 1 ] ) );
				await waitFor( () => expect( readDomainSignupCart()?.products ).toHaveLength( 1 ) );
			}
		);

		it( 'leaves checkout once when removing the only bundle', async () => {
			saveDomainSignupCart( bundle );
			const onLeave = vi.fn();
			const setCart = vi.fn< SetCart >( async ( _, { products } ) => ( {
				...getBasicCart(),
				products: products.length ? bundle : [],
			} ) );
			renderDomainSignup( { width: 1280, isSignedIn: false, setCart, onLeave } );

			await userEvent.click(
				await screen.findByRole( 'button', { name: 'Remove Domain Bundle' } )
			);
			const dialog = await screen.findByRole( 'dialog', { name: 'Remove domain bundle' } );
			await userEvent.click( within( dialog ).getByRole( 'button', { name: 'Remove' } ) );

			await waitFor( () => expect( onLeave ).toHaveBeenCalledTimes( 1 ) );
			expect( onLeave ).toHaveBeenCalledWith( { hasClearedCart: true } );
			expect( readDomainSignupCart() ).toBeUndefined();
		} );

		it( 'lists a domain bundle once in the summary', async () => {
			saveDomainSignupCart( cartProducts );
			const { container } = renderDomainSignup( {
				width: 1280,
				isSignedIn: false,
				setCart: async () => ( { ...getBasicCart(), products: cartProducts } ),
			} );

			const rows = await waitFor( () => {
				const found = container.querySelectorAll( '.checkout-redesign-order-items__item' );
				expect( found ).toHaveLength( 2 );
				return found;
			} );
			expect( rows[ 0 ] ).toHaveTextContent(
				/Domain Bundle.*60.*15.*Renews at R\$\s?60\/year.*example\.com.*example\.net.*example\.blog/
			);
			expect( rows[ 1 ] ).toHaveTextContent( 'foo.cash' );
		} );

		it( 'offers every length but 100 years, which needs the usual checkout', async () => {
			const lengths = [ 1, 2, 100 ].map( ( years ): ResponseCartProductVariant => ( {
				product_id: domainProduct.product_id,
				product_slug: domainProduct.product_slug,
				bill_period_in_months: 12 * years,
				currency: 'BRL',
				price_integer: 500 * years,
				price_before_discounts_integer: 500 * years,
				introductory_offer_discount_integer: 0,
				introductory_offer_terms: {},
				volume: years,
			} ) );
			saveDomainSignupCart( [ domainProduct ] );
			renderDomainSignup( {
				width: 1280,
				isSignedIn: false,
				setCart: async () => ( {
					...getBasicCart(),
					products: [ { ...domainProduct, product_variants: lengths } ],
				} ),
			} );

			const menu = await screen.findByRole( 'combobox', {
				name: 'Registration length for foo.cash',
			} );
			expect(
				within( menu )
					.getAllByRole( 'option' )
					.map( ( option ) => option.textContent?.split( ',' )[ 0 ] )
			).toEqual( [ 'One year', 'Two years' ] );
		} );
	} );
} );
