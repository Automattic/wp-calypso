/**
 * @vitest-environment jsdom
 */
// @ts-nocheck - TODO: Fix TypeScript issues
import { GOOGLE_WORKSPACE_BUSINESS_STARTER_YEARLY } from '@automattic/calypso-products';
import { useFormStatus } from '@automattic/composite-checkout';
import { ResponseCart } from '@automattic/shopping-cart';
import { render, screen, within, waitFor, act, configure } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useViewportMatch } from '@wordpress/compose';
import React from 'react';
import { type Mock, vi } from 'vitest';
import * as Tracks from 'calypso/lib/analytics/tracks';
import { navigate } from 'calypso/lib/navigate';
import { isMarketplaceProduct } from 'calypso/state/products-list/selectors';
import { getPlansBySiteId } from 'calypso/state/sites/plans/selectors/get-plans-by-site';
import * as PrePurchaseNotices from '../components/prepurchase-notices';
import {
	contactDetailsActions,
	resolvedRenewalDataStore,
	resetCheckoutStores,
	wpcomGiftDetailsStore,
} from '../lib/checkout-stores';
import { saveWpcomGiftDetailsForLogin } from '../lib/wpcom-gift-details';
import {
	domainProduct,
	planWithoutDomain,
	mockSetCartEndpointWith,
	getActivePersonalPlanDataForType,
	countryList,
	getBasicCart,
	mockMatchMediaOnWindow,
	mockGetPaymentMethodsEndpoint,
	mockGetVatInfoEndpoint,
	mockGetSiteDomainsEndpoint,
	mockGetSupportedCountriesEndpoint,
	mockLogStashEndpoint,
	mockPayPalConfigurationEndpoint,
} from './util';
import { MockCheckout } from './util/mock-checkout';
import type { SitelessCheckoutType } from '@automattic/wpcom-checkout';

vi.mock( 'calypso/state/sites/plans/selectors/get-plans-by-site' );
vi.mock( 'calypso/lib/analytics/utils/refresh-country-code-cookie-gdpr' );
vi.mock( 'calypso/state/products-list/selectors/is-marketplace-product' );
vi.mock( 'calypso/lib/navigate' );
vi.mock( 'calypso/blocks/login/blackbox-challenge', async () => {
	const { useEffect } = await vi.importActual< typeof import( 'react' ) >( 'react' );
	return {
		default: function MockBlackboxChallenge( { onSubmitBlockedChange } ) {
			useEffect( () => onSubmitBlockedChange?.( false ), [ onSubmitBlockedChange ] );
			return null;
		},
	};
} );

// Most waits here cover loading and rendering the whole checkout, which takes about 200ms on an
// idle machine but more than RTL's default 1000ms when the CPU is shared with other test workers.
configure( { asyncUtilTimeout: 3000 } );

// Every keystroke re-renders the whole checkout, so enter each value in one input event.
async function enterText(
	user: ReturnType< typeof userEvent.setup >,
	input: HTMLElement,
	text: string
) {
	await user.click( input );
	await user.paste( text );
}

describe( 'CheckoutMain', () => {
	const initialCart = getBasicCart();
	const notices = { showNotice: vi.fn(), removeNotice: vi.fn() };

	const mockSetCartEndpoint = mockSetCartEndpointWith( {
		currency: initialCart.currency,
		locale: initialCart.locale,
	} );

	beforeEach( () => {
		resetCheckoutStores();
		vi.clearAllMocks();
		( getPlansBySiteId as Mock ).mockImplementation( () => ( {
			data: getActivePersonalPlanDataForType( 'yearly' ),
		} ) );
		mockGetSiteDomainsEndpoint( [] );
		( isMarketplaceProduct as Mock ).mockImplementation( () => false );

		mockGetPaymentMethodsEndpoint( [] );
		mockLogStashEndpoint();
		mockPayPalConfigurationEndpoint();
		mockGetVatInfoEndpoint( {} );
		mockGetSupportedCountriesEndpoint( countryList );
		mockMatchMediaOnWindow();
	} );

	it( 'renders the line items with prices', async () => {
		render( <MockCheckout initialCart={ initialCart } setCart={ mockSetCartEndpoint } /> );
		await waitFor( () => {
			screen
				.getAllByText( 'WordPress.com Personal' )
				.map( ( element ) => element.closest( '.checkout-line-item' ) )
				.filter( ( container ): container is Element => container !== null )
				.forEach( ( container ) => {
					const priceEl = container.querySelector( '.checkout-line-item__price' );
					expect( priceEl ).toHaveTextContent( 'R$12' );
					expect( priceEl ).toHaveTextContent( '/month' );
				} );
		} );
	} );

	it( 'reports form submission during payment preparation and readiness afterwards', async () => {
		function FormControls() {
			const { setFormSubmitting, setFormReady } = useFormStatus();
			return (
				<>
					<button onClick={ setFormSubmitting }>Submit test form</button>
					<button onClick={ setFormReady }>Reset test form</button>
				</>
			);
		}
		const notices = vi.spyOn( PrePurchaseNotices, 'default' ).mockImplementation( FormControls );
		const onFormSubmittingChange = vi.fn();
		const user = userEvent.setup();
		try {
			render(
				<MockCheckout
					initialCart={ initialCart }
					setCart={ mockSetCartEndpoint }
					additionalProps={ { onFormSubmittingChange } }
				/>
			);
			await user.click( await screen.findByRole( 'button', { name: 'Submit test form' } ) );
			await waitFor( () => expect( onFormSubmittingChange ).toHaveBeenLastCalledWith( true ) );

			await user.click( screen.getByRole( 'button', { name: 'Reset test form' } ) );
			await waitFor( () => expect( onFormSubmittingChange ).toHaveBeenLastCalledWith( false ) );
		} finally {
			notices.mockRestore();
		}
	} );

	it( 'renders the line items with prices when logged-out', async () => {
		const cartChanges = { products: [] };
		render(
			<MockCheckout
				initialCart={ initialCart }
				cartChanges={ cartChanges }
				useUndefinedSiteId
				additionalProps={ {
					isLoggedOutCart: true,
					productAliasFromUrl: 'personal',
					sitelessCheckoutType: 'jetpack',
				} }
			/>
		);
		await waitFor( () => {
			screen
				.getAllByText( 'WordPress.com Personal' )
				.map( ( element ) => element.closest( '.checkout-line-item' ) )
				.filter( ( container ): container is Element => container !== null )
				.forEach( ( container ) => {
					const priceEl = container.querySelector( '.checkout-line-item__price' );
					expect( priceEl ).toHaveTextContent( 'R$12' );
					expect( priceEl ).toHaveTextContent( '/month' );
				} );
		} );
	} );

	it( 'renders the tax amount', async () => {
		render( <MockCheckout initialCart={ initialCart } setCart={ mockSetCartEndpoint } /> );
		await waitFor( () => {
			screen
				.getAllByText( 'Tax' )
				.map( ( element ) => element.closest( '.checkout-line-item' ) )
				.filter( ( container ): container is Element => container !== null )
				.forEach( ( container ) => {
					expect( container ).toHaveTextContent( 'R$7' );
				} );
		} );
	} );

	it( 'shows pending tax as a separate value in the order summary before billing details are set', async () => {
		const { container } = render(
			<MockCheckout
				initialCart={ initialCart }
				cartChanges={ { tax: { display_taxes: false, location: {} }, total_tax_integer: 0 } }
				setCart={ mockSetCartEndpoint }
			/>
		);

		const pendingTax = await screen.findByText( 'To be calculated' );
		const summary = container.querySelector( '.checkout__summary-card' );
		expect( summary ).toContainElement( pendingTax );
		expect( within( pendingTax.parentElement ).getByText( 'Tax' ) ).toBeVisible();
		expect( pendingTax ).toBeVisible();
	} );

	it.each( [ 0, 700 ] )(
		'omits pending tax when billing details are set and tax is %i',
		async ( tax ) => {
			render(
				<MockCheckout
					initialCart={ initialCart }
					cartChanges={ {
						tax: { display_taxes: true, location: { country_code: 'US', postal_code: '90210' } },
						total_tax_integer: tax,
					} }
					setCart={ mockSetCartEndpoint }
				/>
			);

			await screen.findByText( 'Summary' );
			expect( screen.queryByText( /to be calculated/i ) ).not.toBeInTheDocument();
		}
	);

	it( 'renders the total estimated amount when no billing info has been added', async () => {
		render( <MockCheckout initialCart={ initialCart } setCart={ mockSetCartEndpoint } /> );
		await waitFor( () => {
			screen
				.getAllByText( 'Total' )
				.map( ( element ) => element.closest( '.checkout-line-item' ) )
				.filter( ( container ): container is Element => container !== null )
				.forEach( ( container ) => {
					expect( container ).toHaveTextContent( 'R$156' );
				} );
		} );
	} );

	it( 'renders the total amount when billing info has been added', async () => {
		const cart: ResponseCart = {
			...initialCart,
			tax: {
				display_taxes: true,
				location: {
					country_code: 'US',
					postal_code: '90210',
				},
			},
		};
		render( <MockCheckout initialCart={ cart } setCart={ mockSetCartEndpoint } /> );
		await waitFor( () => {
			screen
				.getAllByText( 'Total' )
				.map( ( element ) => element.closest( '.checkout-line-item' ) )
				.filter( ( container ): container is Element => container !== null )
				.forEach( ( container ) => {
					expect( container ).toHaveTextContent( 'R$156' );
				} );
		} );
	} );

	it( 'renders the checkout summary', async () => {
		render( <MockCheckout initialCart={ initialCart } setCart={ mockSetCartEndpoint } /> );
		expect( await screen.findByText( 'Purchase Details' ) ).toBeInTheDocument();
		expect( navigate ).not.toHaveBeenCalled();
	} );

	it( 'records a Tracks event each time the checkout summary is toggled', async () => {
		const recordTracksEvent = vi.spyOn( Tracks, 'recordTracksEvent' );
		const toggleEvents = () =>
			recordTracksEvent.mock.calls.filter(
				( [ eventName ] ) => eventName === 'calypso_checkout_summary_toggle'
			);
		const user = userEvent.setup();
		try {
			render( <MockCheckout initialCart={ initialCart } setCart={ mockSetCartEndpoint } /> );
			// The button is for phones. CSS hides it at jsdom's 1024px width, so `findByRole` can't.
			const summaryButton = ( await screen.findByText( 'Purchase Details' ) ).closest( 'button' );
			expect( toggleEvents() ).toEqual( [] );

			await user.click( summaryButton );
			expect( toggleEvents() ).toEqual( [
				[ 'calypso_checkout_summary_toggle', { is_open: true } ],
			] );
			expect( summaryButton.closest( '.is-visible' ) ).not.toBeNull();

			await user.click( summaryButton );
			expect( toggleEvents() ).toEqual( [
				[ 'calypso_checkout_summary_toggle', { is_open: true } ],
				[ 'calypso_checkout_summary_toggle', { is_open: false } ],
			] );
			expect( summaryButton.closest( '.is-visible' ) ).toBeNull();
		} finally {
			recordTracksEvent.mockRestore();
		}
	} );

	it( 'omits the plan step for opted-in Commerce checkout', async () => {
		const originalUrl = window.location.href;
		window.history.replaceState(
			null,
			'',
			'/checkout/foo.com?showDomainStep&showPurchaseSteps=true&redirect_to=/setup/transferring-hosted-site'
		);
		const ViewportWidthProvider = useViewportMatch.__experimentalWidthProvider;
		try {
			render(
				<ViewportWidthProvider value={ 1280 }>
					<MockCheckout
						initialCart={ initialCart }
						setCart={ mockSetCartEndpoint }
						additionalProps={ {
							signupFlow: {
								name: null,
								isSignup: false,
								steps: { current: 2, total: 2 },
								affiliateFlow: null,
							},
						} }
					/>
				</ViewportWidthProvider>
			);
			expect( await screen.findByText( 'Select a domain' ) ).toBeVisible();
			expect( screen.getByText( 'Complete payment' ) ).toBeVisible();
			expect( screen.queryByText( 'Select a plan' ) ).not.toBeInTheDocument();
		} finally {
			window.history.replaceState( null, '', originalUrl );
		}
	} );

	it( 'removes a product from the cart after clicking to remove it', async () => {
		const cartChanges = { products: [ planWithoutDomain, domainProduct ] };
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ cartChanges }
			/>
		);
		const activeSection = await screen.findByTestId( 'review-order-step--visible' );
		const removeProductButton = await within( activeSection ).findByLabelText(
			'Remove WordPress.com Personal from cart'
		);
		const user = userEvent.setup();

		screen
			.getAllByText( 'WordPress.com Personal' )
			.map( ( element ) => element.closest( '.checkout-line-item' ) )
			.filter( ( container ): container is Element => container !== null )
			.forEach( ( container ) => {
				expect( container ).toBeInTheDocument();
			} );

		await user.click( removeProductButton );
		await waitFor( async () => {
			expect( screen.queryByText( 'WordPress.com Personal' ) ).not.toBeInTheDocument();
		} );
	} );

	it( 'leaves checkout if the cart is empty after removing the last product', async () => {
		const cartChanges = { products: [ planWithoutDomain ] };
		const onLeave = vi.fn();
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ cartChanges }
				additionalProps={ { onLeave } }
			/>
		);
		const activeSection = await screen.findByTestId( 'review-order-step--visible' );
		const removeProductButton = await within( activeSection ).findByLabelText(
			'Remove WordPress.com Personal from cart'
		);
		const user = userEvent.setup();
		await user.click( removeProductButton );
		await waitFor( () => {
			expect( onLeave ).toHaveBeenCalledWith( { hasClearedCart: true } );
		} );
	} );

	it( 'does not leave checkout after removing a product when it is not the last', async () => {
		const cartChanges = { products: [ planWithoutDomain, domainProduct ] };
		const onLeave = vi.fn();
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ cartChanges }
				additionalProps={ { onLeave } }
			/>
		);
		const activeSection = await screen.findByTestId( 'review-order-step--visible' );
		const removeProductButton = await within( activeSection ).findByLabelText(
			'Remove foo.cash from cart'
		);
		const user = userEvent.setup();
		await user.click( removeProductButton );
		await screen.findByText( 'Restore' );
		expect( onLeave ).not.toHaveBeenCalled();
	} );

	it( 'does show the option to restore a removed product', async () => {
		const cartChanges = { products: [ planWithoutDomain, domainProduct ] };
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ cartChanges }
			/>
		);
		const activeSection = await screen.findByTestId( 'review-order-step--visible' );
		const removeProductButton = await within( activeSection ).findByLabelText(
			'Remove foo.cash from cart'
		);
		const user = userEvent.setup();
		await user.click( removeProductButton );

		const restoreButton = await screen.findByText( 'Restore' );
		expect( restoreButton ).toBeInTheDocument();
	} );

	it( 'does restore a removed product when clicking on the `Restore` button', async () => {
		const cartChanges = { products: [ planWithoutDomain, domainProduct ] };
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ cartChanges }
			/>
		);
		const activeSection = await screen.findByTestId( 'review-order-step--visible' );
		const removeProductButton = await within( activeSection ).findByLabelText(
			'Remove foo.cash from cart'
		);
		const user = userEvent.setup();
		await user.click( removeProductButton );

		const restoreButton = await screen.findByText( 'Restore' );
		expect( screen.queryByText( 'foo.cash' ) ).not.toBeInTheDocument();

		await user.click( restoreButton );

		await waitFor( () => {
			screen
				.getAllByText( 'foo.cash' )
				.map( ( element ) => element.closest( '.checkout-line-item' ) )
				.filter( ( container ): container is Element => container !== null )
				.forEach( ( container ) => {
					expect( container ).toBeInTheDocument();
				} );
		} );
	} );

	it( 'does not leave checkout if the cart is empty when it loads', async () => {
		const cartChanges = { products: [] };
		const onLeave = vi.fn();
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ cartChanges }
				additionalProps={ { onLeave } }
			/>
		);
		await screen.findByText( 'You have no items in your cart' );
		expect( onLeave ).not.toHaveBeenCalled();
	} );

	it( 'does not redirect if the cart is empty when it loads but the url has a plan alias', async () => {
		const cartChanges = { products: [] };
		const additionalProps = { productAliasFromUrl: 'personal' };
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ cartChanges }
				additionalProps={ additionalProps }
			/>
		);
		await waitFor( async () => {
			expect( navigate ).not.toHaveBeenCalled();
		} );
	} );

	it( 'adds the aliased plan to the cart when the url has a plan alias', async () => {
		const cartChanges = { products: [] };
		const additionalProps = { productAliasFromUrl: 'personal' };
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ cartChanges }
				additionalProps={ additionalProps }
			/>
		);
		await waitFor( async () => {
			screen
				.getAllByText( 'WordPress.com Personal' )
				.map( ( element ) => element.closest( '.checkout-line-item' ) )
				.filter( ( container ): container is Element => container !== null )
				.forEach( ( container ) => {
					const priceEl = container.querySelector( '.checkout-line-item__price' );
					expect( priceEl ).toHaveTextContent( 'R$12' );
					expect( priceEl ).toHaveTextContent( '/month' );
				} );
		} );
	} );

	it.each( [ undefined, 'jetpack' ] )(
		'shows an error for an empty product slug in %s checkout without updating the cart',
		async ( sitelessCheckoutType ) => {
			const setCart = vi.fn( mockSetCartEndpoint );
			render(
				<MockCheckout
					initialCart={ initialCart }
					setCart={ setCart }
					cartChanges={ { products: [] } }
					additionalProps={ { productAliasFromUrl: ':product', sitelessCheckoutType } }
					notices={ notices }
				/>
			);

			await waitFor( () => {
				expect( notices.showNotice ).toHaveBeenCalledWith( {
					id: 'checkout-cart-error',
					status: 'error',
					content: [
						expect.objectContaining( {
							props: expect.objectContaining( {
								children:
									"I tried and failed to create products matching the identifier ':product'",
							} ),
						} ),
					],
				} );
			} );
			expect( setCart ).not.toHaveBeenCalled();
		}
	);

	it( 'adds the product to the cart when the url has a jetpack product', async () => {
		const cartChanges = { products: [] };
		const additionalProps = { productAliasFromUrl: 'jetpack_scan' };
		render(
			<MockCheckout
				site={ { jetpack: true } }
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ cartChanges }
				additionalProps={ additionalProps }
			/>
		);
		await waitFor( async () => {
			screen
				.getAllByText( 'Jetpack Scan Daily' )
				.map( ( element ) => element.closest( '.checkout-line-item' ) )
				.filter( ( container ): container is Element => container !== null )
				.forEach( ( container ) => {
					expect( container ).toHaveTextContent( 'R$41' );
				} );
		} );
	} );

	it( 'adds two products to the cart when the url has two jetpack products', async () => {
		const cartChanges = { products: [] };
		const additionalProps = { productAliasFromUrl: 'jetpack_scan,jetpack_backup_daily' };
		render(
			<MockCheckout
				site={ { jetpack: true } }
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ cartChanges }
				additionalProps={ additionalProps }
			/>
		);
		await waitFor( async () => {
			screen
				.getAllByText( 'Jetpack Scan Daily' )
				.map( ( element ) => element.closest( '.checkout-line-item' ) )
				.filter( ( container ): container is Element => container !== null )
				.forEach( ( container ) => {
					expect( container ).toHaveTextContent( 'R$41' );
				} );
			screen
				.getAllByText( 'Jetpack Backup (Daily)' )
				.map( ( element ) => element.closest( '.checkout-line-item' ) )
				.filter( ( container ): container is Element => container !== null )
				.forEach( ( container ) => {
					expect( container ).toHaveTextContent( 'R$42' );
				} );
		} );
	} );

	it( 'shows the gift version of the page for a gift checkout', async () => {
		const giftPlan = {
			...planWithoutDomain,
			extra: { ...planWithoutDomain.extra, isWpcomGiftSitelessCheckout: true },
		};
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ { products: [ giftPlan ] } }
			/>
		);

		expect(
			await screen.findByText(
				'You’re giving a year of WordPress.com Personal. One payment, no renewals.'
			)
		).toBeVisible();
		expect( await screen.findByText( 'Gift details' ) ).toBeVisible();
		expect( screen.getByText( 'Billing information' ) ).toBeVisible();
		expect( screen.getByText( 'Payment' ) ).toBeVisible();
		expect( screen.getByText( 'One-year gift' ) ).toBeInTheDocument();
		expect( screen.queryByText( 'Change plan' ) ).not.toBeInTheDocument();
		expect( screen.getByText( 'No auto-renewal' ) ).toBeInTheDocument();
		expect( screen.getByText( 'What happens next' ) ).toBeInTheDocument();
		expect( screen.queryByText( 'Your order' ) ).not.toBeInTheDocument();
	} );

	it( 'lets a gift checkout remove its coupon from the summary', async () => {
		const giftPlan = {
			...planWithoutDomain,
			extra: { ...planWithoutDomain.extra, isWpcomGiftSitelessCheckout: true },
		};
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ { products: [ giftPlan ] } }
				additionalProps={ { couponCode: 'MYCOUPONCODE', coupon_savings_total_integer: 10 } }
			/>
		);

		expect( await screen.findByLabelText( 'Remove coupon' ) ).toBeInTheDocument();
	} );

	it( 'offers to change the gift plan when the buyer can go back to the plans', async () => {
		const giftPlan = {
			...planWithoutDomain,
			extra: { ...planWithoutDomain.extra, isWpcomGiftSitelessCheckout: true },
		};
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ { products: [ giftPlan ] } }
				additionalProps={ { canChangePlan: true } }
			/>
		);

		expect( await screen.findByText( 'Change plan' ) ).toBeInTheDocument();
	} );

	it( 'does not continue past the gift details with an invalid recipient email', async () => {
		const user = userEvent.setup();
		const giftPlan = {
			...planWithoutDomain,
			extra: { ...planWithoutDomain.extra, isWpcomGiftSitelessCheckout: true },
		};
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ { products: [ giftPlan ] } }
			/>
		);

		await enterText( user, await screen.findByLabelText( 'Your name' ), 'Ana' );
		await enterText( user, screen.getByLabelText( 'Your email' ), 'ana@example.com' );
		await enterText( user, screen.getByLabelText( 'Their name' ), 'Lena' );
		await enterText( user, screen.getByLabelText( 'Their email' ), 'lena' );
		await enterText( user, screen.getByLabelText( 'Confirm their email' ), 'lena' );
		await user.click( screen.getByLabelText( 'Continue with the entered gift details' ) );

		expect( await screen.findByText( 'Please enter a valid email address.' ) ).toBeVisible();
		expect( screen.getByText( 'For Lena' ) ).toBeInTheDocument();
	} );

	it( 'does not continue past the gift details when the confirmation differs from their email', async () => {
		const user = userEvent.setup();
		const giftPlan = {
			...planWithoutDomain,
			extra: { ...planWithoutDomain.extra, isWpcomGiftSitelessCheckout: true },
		};
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ { products: [ giftPlan ] } }
			/>
		);

		await enterText( user, await screen.findByLabelText( 'Your name' ), 'Ana' );
		await enterText( user, screen.getByLabelText( 'Your email' ), 'ana@example.com' );
		await enterText( user, screen.getByLabelText( 'Their name' ), 'Lena' );
		await enterText( user, screen.getByLabelText( 'Their email' ), 'lena@example.com' );
		await enterText( user, screen.getByLabelText( 'Confirm their email' ), 'lena@example.org' );
		await user.click( screen.getByLabelText( 'Continue with the entered gift details' ) );

		expect( await screen.findByText( 'The emails don’t match.' ) ).toBeVisible();
		expect( screen.getByLabelText( 'Confirm their email' ) ).toBeVisible();
		expect( screen.queryByText( 'To: Lena (lena@example.com)' ) ).not.toBeInTheDocument();
	} );

	it( 'prefills the logged-out billing email from the gift details step and clears gift details on unmount', async () => {
		const user = userEvent.setup();
		const giftPlan = {
			...planWithoutDomain,
			extra: { ...planWithoutDomain.extra, isWpcomGiftSitelessCheckout: true },
		};
		const { unmount } = render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ { products: [ giftPlan ] } }
				additionalProps={ { isLoggedOutCart: true } }
			/>
		);

		await enterText( user, await screen.findByLabelText( 'Your name' ), ' Ana ' );
		await enterText( user, screen.getByLabelText( 'Your email' ), ' ana@example.com ' );
		await enterText( user, screen.getByLabelText( 'Their name' ), ' Lena ' );
		await enterText( user, screen.getByLabelText( 'Their email' ), 'lena@example.com' );
		await enterText( user, screen.getByLabelText( 'Confirm their email' ), ' Lena@Example.com ' );
		await user.click( screen.getByLabelText( 'Continue with the entered gift details' ) );

		expect( await screen.findByText( 'From: Ana (ana@example.com)' ) ).toBeVisible();
		expect( screen.getByText( 'To: Lena (lena@example.com)' ) ).toBeVisible();
		expect( screen.getByLabelText( 'Email' ) ).toHaveValue( 'ana@example.com' );

		unmount();
		expect( wpcomGiftDetailsStore.get().recipientName ).toBe( '' );
	} );

	it( 'restores saved gift details when returning from the login form', async () => {
		saveWpcomGiftDetailsForLogin( {
			buyerName: 'Ana',
			buyerEmail: 'ana@example.com',
			recipientName: 'Lena',
			recipientEmail: 'lena@example.com',
			recipientEmailConfirmation: 'lena@example.com',
			message: 'Happy birthday!',
		} );
		const giftPlan = {
			...planWithoutDomain,
			extra: { ...planWithoutDomain.extra, isWpcomGiftSitelessCheckout: true },
		};
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ { products: [ giftPlan ] } }
				additionalProps={ { isUserComingFromLoginForm: true } }
			/>
		);

		expect( await screen.findByLabelText( 'Their name' ) ).toHaveValue( 'Lena' );
		expect( screen.getByLabelText( 'Confirm their email' ) ).toHaveValue( 'lena@example.com' );
		expect( screen.getByLabelText( 'Personal message (optional)' ) ).toHaveValue(
			'Happy birthday!'
		);
	} );

	it( 'does not show the gift version of the page for other checkouts', async () => {
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ { products: [ planWithoutDomain ] } }
			/>
		);

		expect( await screen.findByText( 'Enter your billing information' ) ).toBeVisible();
		expect( screen.queryByText( 'One-year gift' ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'Gift details' ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'No auto-renewal' ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'What happens next' ) ).not.toBeInTheDocument();
	} );

	it( 'adds the product to the siteless cart when the url has an akismet product', async () => {
		const cartChanges = { products: [] };
		const additionalProps = {
			productAliasFromUrl: 'ak_plus_yearly_1',
			sitelessCheckoutType: 'akismet' as SitelessCheckoutType,
			isNoSiteCart: true,
		};

		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ cartChanges }
				additionalProps={ additionalProps }
			/>
		);

		await waitFor( async () => {
			screen
				.getAllByText( 'Akismet Plus (10K requests/month)' )
				.map( ( element ) => element.closest( '.checkout-line-item' ) )
				.filter( ( container ): container is Element => container !== null )
				.forEach( ( container ) => {
					expect( container ).toHaveTextContent( '$100' );
				} );
		} );
	} );

	it( 'adds second product when the url has two akismet products', async () => {
		const cartChanges = { products: [] };
		const additionalProps = {
			productAliasFromUrl: 'ak_plus_yearly_1,ak_plus_yearly_2',
			sitelessCheckoutType: 'akismet' as SitelessCheckoutType,
			isNoSiteCart: true,
		};

		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ cartChanges }
				additionalProps={ additionalProps }
			/>
		);

		await waitFor( async () => {
			screen
				.getAllByText( 'Akismet Plus (20K requests/month)' )
				.map( ( element ) => element.closest( '.checkout-line-item' ) )
				.filter( ( container ): container is Element => container !== null )
				.forEach( ( container ) => {
					expect( container ).toHaveTextContent( '$200' );
				} );
		} );
	} );

	it( 'does not redirect if the cart is empty when it loads but the url has a concierge session', async () => {
		const cartChanges = { products: [] };
		const additionalProps = { productAliasFromUrl: 'concierge-session' };
		await act( async () => {
			render(
				<MockCheckout
					initialCart={ initialCart }
					setCart={ mockSetCartEndpoint }
					cartChanges={ cartChanges }
					additionalProps={ additionalProps }
				/>
			);
		} );
		expect( navigate ).not.toHaveBeenCalled();
	} );

	it( 'adds the domain mapping product to the cart when the url has a concierge session', async () => {
		const cartChanges = { products: [ planWithoutDomain ] };
		const additionalProps = { productAliasFromUrl: 'concierge-session' };
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ cartChanges }
				additionalProps={ additionalProps }
			/>
		);
		await waitFor( async () => {
			screen
				.getAllByText( 'WordPress.com Personal' )
				.map( ( element ) => element.closest( '.checkout-line-item' ) )
				.filter( ( container ): container is Element => container !== null )
				.forEach( ( container ) => {
					const priceEl = container.querySelector( '.checkout-line-item__price' );
					expect( priceEl ).toHaveTextContent( 'R$12' );
					expect( priceEl ).toHaveTextContent( '/month' );
				} );
			screen
				.getAllByText( 'Support Session' )
				.map( ( element ) => element.closest( '.checkout-line-item' ) )
				.filter( ( container ): container is Element => container !== null )
				.forEach( ( container ) => {
					expect( container ).toHaveTextContent( 'R$49' );
				} );
		} );
	} );

	it( 'does not redirect if the cart is empty when it loads but the url has a theme', async () => {
		const cartChanges = { products: [] };
		const additionalProps = { productAliasFromUrl: 'theme:ovation' };
		await act( async () => {
			render(
				<MockCheckout
					initialCart={ initialCart }
					setCart={ mockSetCartEndpoint }
					cartChanges={ cartChanges }
					additionalProps={ additionalProps }
				/>
			);
		} );
		expect( navigate ).not.toHaveBeenCalled();
	} );

	it( 'adds the theme product to the cart when the url has a theme', async () => {
		const cartChanges = { products: [ planWithoutDomain ] };
		const additionalProps = { productAliasFromUrl: 'theme:ovation' };
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ cartChanges }
				additionalProps={ additionalProps }
			/>
		);
		await waitFor( async () => {
			screen
				.getAllByText( 'WordPress.com Personal' )
				.map( ( element ) => element.closest( '.checkout-line-item' ) )
				.filter( ( container ): container is Element => container !== null )
				.forEach( ( container ) => {
					const priceEl = container.querySelector( '.checkout-line-item__price' );
					expect( priceEl ).toHaveTextContent( 'R$12' );
					expect( priceEl ).toHaveTextContent( '/month' );
				} );
			screen
				.getAllByText( 'Premium Theme: Ovation' )
				.map( ( element ) => element.closest( '.checkout-line-item' ) )
				.filter( ( container ): container is Element => container !== null )
				.forEach( ( container ) => {
					expect( container ).toHaveTextContent( 'R$69' );
				} );
		} );
	} );

	it( 'adds the product quantity and domain to the cart when the url has a product with a quantity', async () => {
		const domainName = 'example.com';
		const quantity = 12;
		const productSlug = GOOGLE_WORKSPACE_BUSINESS_STARTER_YEARLY;
		const additionalProps = {
			productAliasFromUrl: `${ productSlug }:${ domainName }:-q-${ quantity }`,
		};
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				additionalProps={ additionalProps }
			/>
		);
		await waitFor( () => {
			screen
				.getAllByText( `Google Workspace for '${ domainName }' and quantity '${ quantity }'` )
				.map( ( element ) => element.closest( '.checkout-line-item' ) )
				.filter( ( container ): container is Element => container !== null )
				.forEach( ( container ) => {
					expect( container ).toBeInTheDocument();
				} );
		} );
	} );

	it( 'adds the product quantity to the cart when the url has a product with a quantity but no domain', async () => {
		const quantity = 12;
		const productSlug = GOOGLE_WORKSPACE_BUSINESS_STARTER_YEARLY;
		const additionalProps = {
			productAliasFromUrl: `${ productSlug }:-q-${ quantity }`,
		};
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				additionalProps={ additionalProps }
			/>
		);
		await waitFor( () => {
			screen
				.getAllByText( `Google Workspace for '' and quantity '${ quantity }'` )
				.map( ( element ) => element.closest( '.checkout-line-item' ) )
				.filter( ( container ): container is Element => container !== null )
				.forEach( ( container ) => {
					expect( container ).toBeInTheDocument();
				} );
		} );
	} );

	it( 'does not redirect if the cart is empty when it loads but the url has a domain map', async () => {
		const cartChanges = { products: [] };
		const additionalProps = { productAliasFromUrl: 'domain-mapping:bar.com' };
		await act( async () => {
			render(
				<MockCheckout
					initialCart={ initialCart }
					setCart={ mockSetCartEndpoint }
					cartChanges={ cartChanges }
					additionalProps={ additionalProps }
				/>
			);
		} );
		expect( navigate ).not.toHaveBeenCalled();
	} );

	it( 'adds the domain mapping product to the cart when the url has a domain map', async () => {
		const cartChanges = { products: [ planWithoutDomain ] };
		const additionalProps = { productAliasFromUrl: 'domain-mapping:bar.com' };
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ cartChanges }
				additionalProps={ additionalProps }
			/>
		);
		await waitFor( async () => {
			screen
				.getAllByText( 'WordPress.com Personal' )
				.map( ( element ) => element.closest( '.checkout-line-item' ) )
				.filter( ( container ): container is Element => container !== null )
				.forEach( ( container ) => {
					const priceEl = container.querySelector( '.checkout-line-item__price' );
					expect( priceEl ).toHaveTextContent( 'R$12' );
					expect( priceEl ).toHaveTextContent( '/month' );
				} );
			expect( screen.getAllByText( 'Domain Mapping: billed annually' ) ).toHaveLength( 1 );
			screen
				.getAllByText( 'bar.com' )
				.map( ( element ) => element.closest( '.checkout-line-item' ) )
				.filter( ( container ): container is Element => container !== null )
				.forEach( ( container ) => {
					expect( container ).toHaveTextContent( 'R$0' );
				} );
		} );
	} );

	it( 'adds renewal product to the cart when the url has a renewal', async () => {
		const cartChanges = { products: [] };
		const additionalProps = { productAliasFromUrl: 'personal-bundle', purchaseId: '12345' };
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ cartChanges }
				additionalProps={ additionalProps }
			/>
		);
		await waitFor( async () => {
			screen
				.getAllByText( 'WordPress.com Personal' )
				.map( ( element ) => element.closest( '.checkout-line-item' ) )
				.filter( ( container ): container is Element => container !== null )
				.forEach( ( container ) => {
					const priceEl = container.querySelector( '.checkout-line-item__price' );
					expect( priceEl ).toHaveTextContent( 'R$12' );
					expect( priceEl ).toHaveTextContent( '/month' );
				} );
		} );
	} );

	it( 'adds renewal product to the cart when the url has a renewal with a domain registration', async () => {
		const cartChanges = { products: [] };
		const additionalProps = { productAliasFromUrl: 'domain_reg:foo.cash', purchaseId: '12345' };
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ cartChanges }
				additionalProps={ additionalProps }
			/>
		);
		await waitFor( async () => {
			expect( screen.getAllByText( 'Domain Registration: billed annually' ) ).toHaveLength( 1 );
			expect( screen.getAllByText( 'foo.cash' ) ).toHaveLength( 2 );
		} );
	} );

	it( 'adds renewal product to the cart when the url has a renewal with a domain mapping', async () => {
		const cartChanges = { products: [] };
		const additionalProps = { productAliasFromUrl: 'domain_map:bar.com', purchaseId: '12345' };
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ cartChanges }
				additionalProps={ additionalProps }
			/>
		);
		await waitFor( async () => {
			expect( screen.getAllByText( 'Domain Mapping: billed annually' ) ).toHaveLength( 1 );
			expect( screen.getAllByText( 'bar.com' ) ).toHaveLength( 2 );
		} );
	} );

	it( 'adds renewal products to the cart when the url has multiple renewals', async () => {
		const cartChanges = { products: [] };
		const additionalProps = {
			productAliasFromUrl: 'domain_map:bar.com,domain_reg:bar.com',
			purchaseId: '12345,54321',
		};
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ cartChanges }
				additionalProps={ additionalProps }
			/>
		);
		await waitFor( () => {
			expect( screen.getAllByText( 'Domain Mapping: billed annually' ) ).toHaveLength( 1 );
			expect( screen.getAllByText( 'Domain Registration: billed annually' ) ).toHaveLength( 1 );
			expect( screen.getAllByText( 'bar.com' ) ).toHaveLength( 4 );
		} );
	} );

	it( 'replaces a renewal left in the cart when the url has a different renewal', async () => {
		const leftoverRenewal = {
			...domainProduct,
			extra: { purchaseType: 'renewal', purchaseId: 99999 },
		};
		const cartChanges = { products: [ leftoverRenewal ] };
		const additionalProps = { productAliasFromUrl: 'personal-bundle', purchaseId: '12345' };
		const setCart = vi.fn( mockSetCartEndpoint );
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ setCart }
				cartChanges={ cartChanges }
				additionalProps={ additionalProps }
			/>
		);
		await waitFor( () => {
			expect( setCart ).toHaveBeenCalled();
			expect( setCart.mock.lastCall[ 1 ].products ).toEqual( [
				expect.objectContaining( {
					product_slug: 'personal-bundle',
					extra: expect.objectContaining( { purchaseId: '12345', purchaseType: 'renewal' } ),
				} ),
			] );
		} );
		expect( ( await screen.findAllByText( 'WordPress.com Personal' ) ).length ).toBeGreaterThan(
			0
		);
		expect( screen.queryByText( 'foo.cash' ) ).not.toBeInTheDocument();
	} );

	it( 'adds the product to the cart for a gift renewal', async () => {
		const cartChanges = { products: [] };
		const additionalProps = {
			productAliasFromUrl: 'personal-bundle',
			purchaseId: '12345',
			siteId: 0,
			siteSlug: 'no-site',
			couponCode: null,
			isLoggedOutCart: false,
			isNoSiteCart: false,
			isGiftPurchase: true,
		};

		render(
			<MockCheckout
				cartKey="no-site"
				cartChanges={ cartChanges }
				additionalProps={ additionalProps }
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				notices={ notices }
			/>
		);
		await waitFor( async () => {
			expect( navigate ).not.toHaveBeenCalled();
		} );
		expect(
			await screen.findByText( /WordPress.com Personal/, {
				ignore: '.cost-overrides-list-product__title',
			} )
		).toBeInTheDocument();
		// There are two versions of the "Gift" label: one shown at small width and one at wide width.
		expect( ( await screen.findAllByText( 'Gift' ) ).length ).toBeGreaterThan( 0 );
		expect( notices.showNotice ).not.toHaveBeenCalled();
	} );

	it.each( [
		[ [ 'isAkismetSitelessCheckout' ], 'akismet_siteless_checkout', 'akismet' ],
		[ [ 'isMarketplaceSitelessCheckout' ], 'marketplace_siteless_checkout', 'marketplace' ],
		[ [ 'isWpcomSitelessCheckout' ], 'wpcom_siteless_checkout', 'wpcom' ],
		// The server sends both flags on a Studio product.
		[
			[ 'isWpcomSitelessCheckout', 'isStudioSitelessCheckout' ],
			'wpcom_siteless_checkout',
			'studio',
		],
	] )(
		'takes the siteless type of a renewal by subscription ID from the cart flags %s',
		async ( cartFlags, expectedCheckoutFlow, expectedSitelessCheckoutType ) => {
			const recordTracksEvent = vi.spyOn( Tracks, 'recordTracksEvent' );
			// The server flags a renewal of a purchase on a holding site; the URL has no product.
			const setCartWithHoldingSiteRenewal: typeof mockSetCartEndpoint = ( cartKey, requestCart ) =>
				mockSetCartEndpoint( cartKey, {
					...requestCart,
					products: requestCart.products.map( ( product ) =>
						product.extra.purchaseType === 'renewal'
							? {
									...product,
									product_slug: 'personal-bundle',
									extra: {
										...product.extra,
										...Object.fromEntries( cartFlags.map( ( flag ) => [ flag, true ] ) ),
									},
								}
							: product
					),
				} );
			try {
				const { unmount } = render(
					<MockCheckout
						cartKey="no-site"
						cartChanges={ { products: [] } }
						additionalProps={ {
							purchaseId: '12345',
							productAliasFromUrl: undefined,
							siteId: 0,
							siteSlug: 'no-site',
							sitelessCheckoutType: undefined,
						} }
						initialCart={ initialCart }
						setCart={ setCartWithHoldingSiteRenewal }
					/>
				);

				expect(
					await screen.findByText( /WordPress.com Personal/, {
						ignore: '.cost-overrides-list-product__title',
					} )
				).toBeInTheDocument();
				await waitFor( () => {
					expect( recordTracksEvent ).toHaveBeenCalledWith(
						'calypso_checkout_page_view',
						expect.objectContaining( { checkout_flow: expectedCheckoutFlow } )
					);
				} );
				// The checkout header brands itself from this.
				expect( resolvedRenewalDataStore.get() ).toEqual( {
					sitelessCheckoutType: expectedSitelessCheckoutType,
				} );

				// A later checkout must not take this renewal's brand.
				unmount();
				expect( resolvedRenewalDataStore.get() ).toBeNull();
			} finally {
				recordTracksEvent.mockRestore();
			}
		}
	);

	it( 'adds the coupon to the cart when the url has a coupon code', async () => {
		const cartChanges = { products: [ planWithoutDomain ] };
		const additionalProps = {
			couponCode: 'MYCOUPONCODE',
			coupon_savings_total_integer: 10,
		};
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ cartChanges }
				additionalProps={ additionalProps }
			/>
		);
		await waitFor( () => {
			screen
				.getAllByText( 'WordPress.com Personal' )
				.map( ( element ) => element.closest( '.checkout-line-item' ) )
				.filter( ( container ): container is Element => container !== null )
				.forEach( ( container ) => {
					const priceEl = container.querySelector( '.checkout-line-item__price' );
					expect( priceEl ).toHaveTextContent( 'R$12' );
					expect( priceEl ).toHaveTextContent( '/month' );
				} );
			screen
				.getAllByText( 'Coupon: MYCOUPONCODE' )
				.map( ( element ) => element.closest( '.checkout-line-item' ) )
				.filter( ( container ): container is Element => container !== null )
				.forEach( ( container ) => {
					expect( container ).toHaveTextContent( 'R$10' );
				} );
		} );
	} );

	it( 'Disables email field in A4A express checkout', async () => {
		const cartChanges = {
			products: [
				{
					...planWithoutDomain,
					extra: { ...planWithoutDomain.extra, isA4ASitelessCheckout: true },
				},
			],
		};

		// For A4A, we supply email during pre-load.
		contactDetailsActions.updateEmail( 'test@example.com' );

		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ cartChanges }
				additionalProps={ {
					sitelessCheckoutType: 'a4a' as SitelessCheckoutType,
					isLoggedOutCart: true,
					siteSlug: '',
					siteId: 0,
				} }
			/>
		);
		await waitFor( () => {
			const emailField = screen.getByLabelText( 'Email' );
			expect( emailField ).toBeDisabled();
		}, [] );
	} );

	it( 'displays cart errors in a notice with a stable ID so repeats replace rather than stack', async () => {
		const cartChanges = { products: [] };
		const additionalProps = { productAliasFromUrl: 'personal-bundle' };
		render(
			<MockCheckout
				initialCart={ initialCart }
				cartChanges={ cartChanges }
				additionalProps={ additionalProps }
				setCart={ () => Promise.reject( new Error( 'The cart could not be updated' ) ) }
				notices={ notices }
			/>
		);
		await waitFor( () => {
			expect( notices.showNotice ).toHaveBeenCalledWith(
				expect.objectContaining( { id: 'checkout-cart-error', status: 'error' } )
			);
		} );
	} );
} );
