/**
 * @vitest-environment jsdom
 */
import config from '@automattic/calypso-config';
import { render, waitFor } from '@testing-library/react';
import { useViewportMatch } from '@wordpress/compose';
import { vi } from 'vitest';
import * as Tracks from 'calypso/lib/analytics/tracks';
import { resetCheckoutStores, signupCheckoutStore } from '../../../lib/checkout-stores';
import {
	countryList,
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
import type { SetCart, SitelessCheckoutType } from '@automattic/shopping-cart';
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
	sitelessCheckoutType?: SitelessCheckoutType,
	productAliasFromUrl?: string
) {
	const isUnified = sitelessCheckoutType === 'unified';
	const { container } = render(
		<ViewportWidthProvider value={ width }>
			<MockCheckout
				initialCart={ { ...getBasicCart(), products: [ planWithoutDomain ] } }
				cartKey={ isUnified ? 'no-user' : undefined }
				useUndefinedSiteId={ isUnified }
				// Only someone signed in has a site's cart.
				user={ isUnified ? null : ( { ID: 1, email: 'me@example.com' } as User ) }
				setCart={
					isUnified || productAliasFromUrl
						? async () => ( { ...getBasicCart(), products: [ planWithoutDomain ] } )
						: undefined
				}
				additionalProps={ {
					checkoutRedesignPreview: { variant, includeGiftsAndRenewals: false },
					sitelessCheckoutType,
					isLoggedOutCart: isUnified,
					productAliasFromUrl: isUnified ? 'personal' : productAliasFromUrl,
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

	it( 'shows single-page signup for a site the buyer has, with nothing that makes a new one', async () => {
		const recordTracksEvent = vi.spyOn( Tracks, 'recordTracksEvent' );
		const { container } = await renderArm( 'single_page_signup', 1280, undefined, 'personal' );
		expect( container.querySelector( '.is-single-page-signup' ) ).toBeInTheDocument();
		// Leaving follows `cancel_to` like any site's checkout, not the pricing page.
		expect( signupCheckoutStore.get() ).toBe( false );
		expect( window.sessionStorage.getItem( 'checkout-redesign-signup-cart' ) ).toBeNull();
		const legal = await waitFor( () => {
			const footer = container.querySelector( '.checkout-pay-button-footer' );
			expect( footer ).toBeInTheDocument();
			return footer;
		} );
		expect( legal ).not.toHaveTextContent( 'you create a WordPress.com account' );
		await waitFor( () =>
			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_checkout_page_view',
				expect.objectContaining( { checkout_variant: 'single_page_signup', has_site: true } )
			)
		);
	} );

	it.each( [
		[ 'single_page_signup', 'unified', { has_site: false } ],
		[ 'faster_to_pay', undefined, {} ],
	] as const )(
		'says in %s’s page view whether there was a site, for single-page signup only',
		async ( variant, sitelessCheckoutType, expected ) => {
			const recordTracksEvent = vi.spyOn( Tracks, 'recordTracksEvent' );
			await renderArm( variant, 1280, sitelessCheckoutType );
			const pageView = await waitFor( () => {
				const call = recordTracksEvent.mock.calls.find(
					( [ name ] ) => name === 'calypso_checkout_page_view'
				);
				expect( call ).toBeDefined();
				return call?.[ 1 ] as Record< string, unknown >;
			} );
			const { has_site } = pageView;
			expect( has_site === undefined ? {} : { has_site } ).toEqual( expected );
			expect( signupCheckoutStore.get() ).toBe( variant === 'single_page_signup' );
		}
	);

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
} );
