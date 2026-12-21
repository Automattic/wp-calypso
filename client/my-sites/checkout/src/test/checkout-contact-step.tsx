/**
 * @vitest-environment jsdom
 */
// @ts-nocheck - TODO: Fix TypeScript issues
import { render, screen, waitFor } from '@testing-library/react';
import { useViewportMatch } from '@wordpress/compose';
import nock from 'nock';
import { type Mock, onTestFinished, vi } from 'vitest';
import { isMarketplaceProduct } from 'calypso/state/products-list/selectors';
import { getPlansBySiteId } from 'calypso/state/sites/plans/selectors/get-plans-by-site';
import { resetCheckoutStores } from '../lib/checkout-stores';
import {
	domainProduct,
	domainTransferProduct,
	planWithBundledDomain,
	planWithoutDomain,
	getActivePersonalPlanDataForType,
	getBasicCart,
	mockMatchMediaOnWindow,
	mockGetVatInfoEndpoint,
	countryList,
	mockCachedContactDetailsEndpoint,
	mockHeldCachedContactDetailsEndpoint,
	mockGetPaymentMethodsEndpoint,
	mockLogStashEndpoint,
	mockPayPalConfigurationEndpoint,
	mockGetSiteDomainsEndpoint,
	mockGetSupportedCountriesEndpoint,
	oneTimePurchase,
} from './util';
import { MockCheckout } from './util/mock-checkout';
import { setupUserNoPointerEvents } from './util/setup-user';
import type { CartKey, ResponseCart } from '@automattic/shopping-cart';

const BEFORE_PREFILL_FALLBACK_MS = 400;

vi.mock( 'calypso/state/sites/plans/selectors/get-plans-by-site' );
vi.mock( 'calypso/lib/analytics/utils/refresh-country-code-cookie-gdpr' );
vi.mock( 'calypso/state/products-list/selectors/is-marketplace-product' );
vi.mock( 'calypso/lib/navigate' );
vi.mock( '@wordpress/compose', async () => ( {
	...( await vi.importActual< typeof import( '@wordpress/compose' ) >( '@wordpress/compose' ) ),
	useViewportMatch: vi.fn(),
} ) );

describe( 'Checkout contact step', () => {
	const mainCartKey = 'foo.com' as CartKey;
	const siteId = 123456;
	const initialCart: ResponseCart = { ...getBasicCart(), cart_key: siteId };
	const defaultPropsForMockCheckout = {
		initialCart,
		cartKey: mainCartKey,
	};

	getPlansBySiteId.mockImplementation( () => ( {
		data: getActivePersonalPlanDataForType( 'yearly' ),
	} ) );
	mockGetSiteDomainsEndpoint( [] );
	isMarketplaceProduct.mockImplementation( () => false );
	mockMatchMediaOnWindow();

	beforeEach( () => {
		( useViewportMatch as Mock ).mockReturnValue( false );
		resetCheckoutStores();
		nock.cleanAll();
		mockGetVatInfoEndpoint( {} );
		mockGetPaymentMethodsEndpoint( [] );
		mockLogStashEndpoint();
		mockPayPalConfigurationEndpoint();
		mockGetSupportedCountriesEndpoint( countryList );
		mockCachedContactDetailsEndpoint( {} );
		mockGetVatInfoEndpoint( {} );
	} );

	it( 'does render the contact step when the purchase is free and some items are recurring', async () => {
		const cartChanges = { total_cost_integer: 0 };
		render( <MockCheckout { ...defaultPropsForMockCheckout } cartChanges={ cartChanges } /> );
		expect( await screen.findByText( /Enter your (billing|contact) information/ ) ).toBeVisible();
	} );

	it( 'does not render the contact step when the purchase is free and all items are one-time purchases', async () => {
		const cartChanges = {
			total_cost_integer: 0,
			products: [ oneTimePurchase ],
		};
		render( <MockCheckout { ...defaultPropsForMockCheckout } cartChanges={ cartChanges } /> );
		await expect( screen.findByText( /Enter your (billing|contact) information/ ) ).toNeverAppear();
	} );

	it( 'renders the step after the contact step as active if the purchase is free and all items are one-time purchases', async () => {
		const cartChanges = {
			total_cost_integer: 0,
			products: [ oneTimePurchase ],
		};
		render( <MockCheckout { ...defaultPropsForMockCheckout } cartChanges={ cartChanges } /> );
		expect( await screen.findByText( 'Free Purchase' ) ).toBeVisible();
	} );

	it( 'renders the contact step when the purchase is not free', async () => {
		render( <MockCheckout { ...defaultPropsForMockCheckout } /> );
		expect(
			await screen.findByText( /Enter your (billing|contact) information/ )
		).toBeInTheDocument();
	} );

	it( 'disables the sidebar Continue button until cached contact details have prefilled', async () => {
		// The sidebar submit area, which renders this Continue, is only used at large viewports.
		( useViewportMatch as Mock ).mockReturnValue( true );
		nock.removeInterceptor( {
			proto: 'https',
			hostname: 'public-api.wordpress.com',
			path: '/rest/v1.1/me/domain-contact-information',
			method: 'GET',
		} );
		const releaseCachedContactDetails = mockHeldCachedContactDetailsEndpoint( {} );
		// `waitFor` advances fake timers; staying under the prefill hook's 800 ms
		// fallback leaves the release as the only way loading ends.
		vi.useFakeTimers( { toFake: [ 'setTimeout' ] } );
		onTestFinished( () => vi.useRealTimers() );
		render( <MockCheckout { ...defaultPropsForMockCheckout } /> );
		// Query inside `waitFor` rather than asserting on a `findBy*` result: with fake
		// timers, `findBy*` advances the clock once more after matching, and a re-render
		// from that can swap the matched node out before the assertion reads it.
		await waitFor( () => {
			expect( screen.getByText( 'Retrieving contact details…' ) ).toBeInTheDocument();
			expect( screen.getByLabelText( 'Continue to the next step' ) ).toBeDisabled();
		} );
		releaseCachedContactDetails();
		await waitFor(
			() => {
				expect( screen.queryByText( 'Retrieving contact details…' ) ).not.toBeInTheDocument();
			},
			{ timeout: BEFORE_PREFILL_FALLBACK_MS }
		);
		await waitFor( () => {
			expect( screen.getByLabelText( 'Continue to the next step' ) ).not.toBeDisabled();
		} );
	} );

	it( 'renders the tax fields only when no domain is in the cart', async () => {
		const cartChanges = { products: [ planWithoutDomain ] };
		render( <MockCheckout { ...defaultPropsForMockCheckout } cartChanges={ cartChanges } /> );
		expect( await screen.findByText( 'Country' ) ).toBeInTheDocument();
		expect( screen.queryByText( 'Phone' ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'Email' ) ).not.toBeInTheDocument();
	} );

	it( 'renders the domain fields when a domain is in the cart', async () => {
		const cartChanges = { products: [ planWithBundledDomain, domainProduct ] };
		render( <MockCheckout { ...defaultPropsForMockCheckout } cartChanges={ cartChanges } /> );
		expect( await screen.findByText( 'Country' ) ).toBeInTheDocument();
		expect( screen.getByText( 'Phone' ) ).toBeInTheDocument();
		expect( screen.getByText( 'Email' ) ).toBeInTheDocument();
	} );

	it( 'renders the domain fields when a domain transfer is in the cart', async () => {
		const cartChanges = { products: [ planWithBundledDomain, domainTransferProduct ] };
		render( <MockCheckout { ...defaultPropsForMockCheckout } cartChanges={ cartChanges } /> );
		expect( await screen.findByText( 'Country' ) ).toBeInTheDocument();
		expect( screen.getByText( 'Phone' ) ).toBeInTheDocument();
		expect( screen.getByText( 'Email' ) ).toBeInTheDocument();
	} );

	it( 'renders a help link in the contact step title when a domain is in the cart', async () => {
		const cartChanges = { products: [ planWithBundledDomain, domainProduct ] };
		render( <MockCheckout { ...defaultPropsForMockCheckout } cartChanges={ cartChanges } /> );

		expect( await screen.findByText( 'Enter your contact information' ) ).toBeInTheDocument();
		expect( await screen.findByRole( 'link', { name: 'Learn more' } ) ).toHaveAttribute(
			'href',
			'https://wordpress.com/support/domains/private-domain-registration/'
		);
	} );

	it( 'does not render country-specific domain fields when no country has been chosen and a domain is in the cart', async () => {
		const cartChanges = { products: [ planWithBundledDomain, domainProduct ] };
		render( <MockCheckout { ...defaultPropsForMockCheckout } cartChanges={ cartChanges } /> );
		expect( await screen.findByText( 'Country' ) ).toBeInTheDocument();
		expect( screen.getByText( 'Phone' ) ).toBeInTheDocument();
		expect( screen.getByText( 'Email' ) ).toBeInTheDocument();
		expect( screen.queryByText( 'Address' ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'City' ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'State' ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'ZIP code' ) ).not.toBeInTheDocument();
	} );

	it( 'renders country-specific domain fields when a country has been chosen and a domain is in the cart', async () => {
		const user = setupUserNoPointerEvents();
		const cartChanges = { products: [ planWithBundledDomain, domainProduct ] };
		render( <MockCheckout { ...defaultPropsForMockCheckout } cartChanges={ cartChanges } /> );
		await user.selectOptions( await screen.findByLabelText( 'Country' ), 'US' );
		expect( await screen.findByText( 'Country' ) ).toBeInTheDocument();
		expect( screen.getByText( 'Phone' ) ).toBeInTheDocument();
		expect( screen.getByText( 'Email' ) ).toBeInTheDocument();
		expect( screen.getByText( 'Address' ) ).toBeInTheDocument();
		expect( screen.getByText( 'City' ) ).toBeInTheDocument();
		expect( screen.getByText( 'State' ) ).toBeInTheDocument();
		expect( screen.getByText( 'ZIP code' ) ).toBeInTheDocument();
	} );

	it( 'renders domain fields with postal code when a country with postal code support has been chosen and a plan is in the cart', async () => {
		const user = setupUserNoPointerEvents();
		const cartChanges = { products: [ planWithoutDomain ] };
		render( <MockCheckout { ...defaultPropsForMockCheckout } cartChanges={ cartChanges } /> );
		await user.selectOptions( await screen.findByLabelText( 'Country' ), 'US' );
		expect( await screen.findByText( 'Country' ) ).toBeInTheDocument();
		expect( screen.getByText( 'Postal code' ) ).toBeInTheDocument();
	} );

	it( 'renders domain fields except postal code when a country without postal code support has been chosen and a plan is in the cart', async () => {
		const user = setupUserNoPointerEvents();
		const cartChanges = { products: [ planWithoutDomain ] };
		render( <MockCheckout { ...defaultPropsForMockCheckout } cartChanges={ cartChanges } /> );
		await user.selectOptions( await screen.findByLabelText( 'Country' ), 'CW' );
		expect( await screen.findByText( 'Country' ) ).toBeInTheDocument();
		expect( screen.queryByText( 'Postal code' ) ).not.toBeInTheDocument();
	} );

	it( 'renders domain fields with postal code when a country with postal code support has been chosen and a domain is in the cart', async () => {
		const user = setupUserNoPointerEvents();
		const cartChanges = { products: [ planWithBundledDomain, domainProduct ] };
		render( <MockCheckout { ...defaultPropsForMockCheckout } cartChanges={ cartChanges } /> );
		await user.selectOptions( await screen.findByLabelText( 'Country' ), 'US' );
		expect( await screen.findByText( 'Country' ) ).toBeInTheDocument();
		expect( screen.getByText( 'Phone' ) ).toBeInTheDocument();
		expect( screen.getByText( 'Email' ) ).toBeInTheDocument();
		expect( screen.getByText( 'ZIP code' ) ).toBeInTheDocument();
	} );

	it( 'autodetects the phone country from a dialing code typed into the phone field', async () => {
		const user = setupUserNoPointerEvents();
		const cartChanges = { products: [ planWithBundledDomain, domainProduct ] };
		const { container } = render(
			<MockCheckout { ...defaultPropsForMockCheckout } cartChanges={ cartChanges } />
		);
		await user.selectOptions( await screen.findByLabelText( 'Country' ), 'US' );
		await user.type( screen.getByPlaceholderText( 'Phone' ), '+447911123456' );

		expect( container.querySelector( '.phone-input__country-select' ) ).toHaveValue( 'GB' );
		expect( screen.getByPlaceholderText( 'Phone' ) ).toHaveValue( '+44 7911 123456' );
	} );

	it( 'renders domain fields except postal code when a country without postal code support has been chosen and a domain is in the cart', async () => {
		const user = setupUserNoPointerEvents();
		const cartChanges = { products: [ planWithBundledDomain, domainProduct ] };
		render( <MockCheckout { ...defaultPropsForMockCheckout } cartChanges={ cartChanges } /> );
		await user.selectOptions( await screen.findByLabelText( 'Country' ), 'CW' );
		expect( await screen.findByText( 'Country' ) ).toBeInTheDocument();
		expect( screen.getByText( 'Phone' ) ).toBeInTheDocument();
		expect( screen.getByText( 'Email' ) ).toBeInTheDocument();
		expect( screen.queryByText( 'Postal Code' ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'Postal code' ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'ZIP code' ) ).not.toBeInTheDocument();
	} );
} );
