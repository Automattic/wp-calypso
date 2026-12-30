/**
 * @vitest-environment jsdom
 */
import config from '@automattic/calypso-config';
import { render, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { saveDomainSignupCart } from 'calypso/lib/domain-signup-cart';
import { resetCheckoutStores } from '../../../lib/checkout-stores';
import { absoluteRedirectThroughPending } from '../../../lib/pending-page';
import {
	countryList,
	domainProduct,
	getBasicCart,
	mockGetPaymentMethodsEndpoint,
	mockGetSiteDomainsEndpoint,
	mockGetSupportedCountriesEndpoint,
	mockGetVatInfoEndpoint,
	mockLogStashEndpoint,
	mockMatchMediaOnWindow,
	mockPayPalConfigurationEndpoint,
} from '../../../test/util';
import { MockCheckout } from '../../../test/util/mock-checkout';
import type { PaymentProcessorOptions } from '../../../types/payment-processors';
import type { CheckoutProvider } from '@automattic/composite-checkout';
import type { ComponentProps } from 'react';

type ProviderProps = ComponentProps< typeof CheckoutProvider >;

const { provider, processor } = vi.hoisted( () => ( {
	provider: { props: undefined as unknown },
	processor: vi.fn(),
} ) );

vi.mock( '@automattic/composite-checkout', async ( importActual ) => ( {
	...( await importActual< object >() ),
	// What checkout gives the payment methods is all these tests need.
	CheckoutProvider: ( props: unknown ) => {
		provider.props = props;
		return null;
	},
} ) );
vi.mock( '../../../lib/free-purchase-processor', () => ( { default: processor } ) );
vi.mock( '../../../lib/pending-page', async ( importActual ) => ( {
	...( await importActual< object >() ),
	absoluteRedirectThroughPending: vi.fn(),
} ) );
vi.mock( 'calypso/lib/analytics/utils/refresh-country-code-cookie-gdpr' );

const domainCart = { ...getBasicCart(), cart_key: 'no-user' as const, products: [ domainProduct ] };

/** Signed-out checkout with a domain, as the host opens it. */
async function openCheckout( variant: 'single_page_signup_domains' | undefined ) {
	render(
		<MockCheckout
			initialCart={ domainCart }
			cartKey="no-user"
			useUndefinedSiteId
			setCart={ async () => domainCart }
			additionalProps={ {
				siteSlug: 'no-user',
				sitelessCheckoutType: 'domainonly',
				isLoggedOutCart: true,
				checkoutRedesignPreview: variant ? { variant, includeGiftsAndRenewals: false } : null,
			} }
		/>
	);
	await waitFor( () =>
		expect( ( provider.props as ProviderProps )?.isLoading ?? false ).toBe( false )
	);
	return provider.props as ProviderProps;
}

describe( 'Where a signed-out domain buyer goes after paying', () => {
	beforeEach( () => {
		provider.props = undefined;
		vi.clearAllMocks();
		resetCheckoutStores();
		window.sessionStorage.clear();
		const isEnabled = config.isEnabled;
		vi.spyOn( config, 'isEnabled' ).mockImplementation(
			( flag ) => flag === 'checkout/single-page-signup-domains' || isEnabled( flag )
		);
		mockGetSiteDomainsEndpoint( [] );
		mockGetPaymentMethodsEndpoint( [] );
		mockLogStashEndpoint();
		mockPayPalConfigurationEndpoint();
		mockGetVatInfoEndpoint( {} );
		mockGetSupportedCountriesEndpoint( countryList );
		mockMatchMediaOnWindow();
		saveDomainSignupCart( [ domainProduct ] );
		// Where the usual checkout finds a signed-out buyer's domains.
		window.localStorage.setItem( 'shoppingCart', JSON.stringify( [ domainProduct ] ) );
	} );

	afterEach( () => {
		vi.restoreAllMocks();
		window.localStorage.removeItem( 'shoppingCart' );
	} );

	it.each( [
		[ 'domain signup', 'single_page_signup_domains', 'no-site' ],
		[ 'the usual checkout', undefined, 'no-user' ],
	] as const )( 'in %s', async ( _name, variant, siteSlug ) => {
		const { onPaymentComplete, paymentProcessors } = await openCheckout( variant );

		// A card: checkout sends the buyer on itself.
		await onPaymentComplete?.( {
			paymentMethodId: 'card',
			paymentProcessorId: 'card',
			transactionLastResponse: {},
		} );
		expect( absoluteRedirectThroughPending ).toHaveBeenCalledWith(
			expect.stringContaining( `/checkout/thank-you/${ siteSlug }/` ),
			expect.objectContaining( { siteSlug } )
		);

		// A redirect, such as PayPal: the processor builds the way back.
		await paymentProcessors[ 'free-purchase' ]( undefined );
		const options: PaymentProcessorOptions = processor.mock.calls[ 0 ][ 0 ];
		expect( options.siteSlug ).toBe( siteSlug );
		expect( options.getThankYouUrl() ).toContain( `/checkout/thank-you/${ siteSlug }/` );
	} );
} );
