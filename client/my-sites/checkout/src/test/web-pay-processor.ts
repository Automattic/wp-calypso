// @ts-nocheck - TODO: Fix TypeScript issues
import { getEmptyResponseCart, getEmptyResponseCartProduct } from '@automattic/shopping-cart';
import { vi } from 'vitest';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import webPayProcessor from '../lib/web-pay-processor';
import {
	mockTransactionsEndpoint,
	mockTransactionsSuccessResponse,
	processorOptions,
	stripeConfiguration,
	basicExpectedDomainDetails,
	countryCode,
	postalCode,
	contactDetailsForDomain,
	mockLogStashEndpoint,
} from './util';

vi.mock( 'calypso/lib/analytics/tracks', async () => ( {
	...( await vi.importActual< typeof import( 'calypso/lib/analytics/tracks' ) >(
		'calypso/lib/analytics/tracks'
	) ),
	recordTracksEvent: vi.fn(),
} ) );

describe( 'webPayProcessor', () => {
	const product = getEmptyResponseCartProduct();
	const domainProduct = {
		...getEmptyResponseCartProduct(),
		meta: 'example.com',
		is_domain_registration: true,
	};
	const cart = { ...getEmptyResponseCart(), products: [ product ] };
	const options = {
		...processorOptions,
		responseCart: cart,
	};

	const stripe = {};

	const basicExpectedStripeRequest = {
		cart: {
			blog_id: 0,
			cart_key: 'no-site',
			coupon: '',
			products: [ product ],
			tax: {
				location: {},
			},
			temporary: false,
		},
		payment: {
			country: 'US',
			country_code: 'US',
			name: 'test name',
			payment_key: 'web-pay-token',
			payment_method: 'WPCOM_Billing_Stripe_Payment_Method',
			payment_partner: 'IE',
			postal_code: '10001',
			zip: '10001',
		},
		tos: {
			locale: 'en',
			path: '/',
			viewport: '0x0',
		},
		ad_conversion: {
			ad_details: '',
			sensitive_pixel_options: '',
		},
	};

	beforeEach( () => {
		mockLogStashEndpoint();
	} );

	it( 'throws an error if there is no stripe object', async () => {
		const submitData = { paymentPartner: 'stripe' };
		await expect( webPayProcessor( 'apple-pay', submitData, options ) ).rejects.toThrow(
			/requires stripe and none was provided/
		);
	} );

	it( 'throws an error if there is no stripeConfiguration object', async () => {
		const submitData = { paymentPartner: 'stripe', stripe };
		await expect( webPayProcessor( 'apple-pay', submitData, options ) ).rejects.toThrow(
			/requires stripeConfiguration and none was provided/
		);
	} );

	it( 'sends the correct data to the endpoint with no site and one product', async () => {
		const transactionsEndpoint = mockTransactionsEndpoint( mockTransactionsSuccessResponse );
		const submitData = {
			stripe,
			stripeConfiguration,
			paymentMethodToken: 'web-pay-token',
			name: 'test name',
		};
		const expected = { payload: { success: 'true' }, type: 'SUCCESS' };
		await expect(
			webPayProcessor( 'apple-pay', submitData, {
				...options,
				contactDetails: {
					countryCode,
					postalCode,
				},
			} )
		).resolves.toStrictEqual( expected );
		expect( transactionsEndpoint ).toHaveBeenCalledWith( basicExpectedStripeRequest );
	} );

	it( 'sends the Apple Pay flow with the transaction and records it in Tracks', async () => {
		const transactionsEndpoint = mockTransactionsEndpoint( mockTransactionsSuccessResponse );
		const submitData = {
			stripe,
			stripeConfiguration,
			paymentMethodToken: 'web-pay-token',
			name: 'test name',
			applePayFlow: 'qr_code',
		};
		await webPayProcessor( 'apple-pay', submitData, {
			...options,
			contactDetails: { countryCode, postalCode },
		} );
		expect( transactionsEndpoint ).toHaveBeenCalledWith( {
			...basicExpectedStripeRequest,
			payment: { ...basicExpectedStripeRequest.payment, apple_pay_flow: 'qr_code' },
		} );
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_checkout_composite_form_submit',
			expect.objectContaining( {
				payment_method: 'WPCOM_Billing_Web_Payment',
				apple_pay_flow: 'qr_code',
			} )
		);
	} );

	it( 'records the Apple Pay flow when the transaction fails', async () => {
		mockTransactionsEndpoint( () => [ 400, { error: 'test_error', message: 'test error' } ] );
		const submitData = {
			stripe,
			stripeConfiguration,
			paymentMethodToken: 'web-pay-token',
			name: 'test name',
			applePayFlow: 'native',
		};
		await webPayProcessor( 'apple-pay', submitData, {
			...options,
			contactDetails: { countryCode, postalCode },
		} );
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_checkout_web_pay_transaction_failed',
			expect.objectContaining( { error: 'test error', apple_pay_flow: 'native' } )
		);
	} );

	it( 'records the revenue and Apple Pay flow when the transaction succeeds', async () => {
		vi.mocked( recordTracksEvent ).mockClear();
		mockTransactionsEndpoint( mockTransactionsSuccessResponse );
		const submitData = {
			stripe,
			stripeConfiguration,
			paymentMethodToken: 'web-pay-token',
			name: 'test name',
			applePayFlow: 'qr_code',
		};
		await webPayProcessor( 'apple-pay', submitData, {
			...options,
			responseCart: { ...cart, total_cost_integer: 4800, currency: 'USD' },
			contactDetails: { countryCode, postalCode },
		} );
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_checkout_web_pay_transaction_success',
			{
				payment_method: 'apple-pay',
				total_cost_integer: 4800,
				currency: 'USD',
				total_cost_usd: 48,
				apple_pay_flow: 'qr_code',
			}
		);
	} );

	it( 'records a Google Pay success without an Apple Pay flow', async () => {
		vi.mocked( recordTracksEvent ).mockClear();
		mockTransactionsEndpoint( mockTransactionsSuccessResponse );
		const submitData = {
			stripe,
			stripeConfiguration,
			paymentMethodToken: 'web-pay-token',
			name: 'test name',
		};
		await webPayProcessor( 'google-pay', submitData, {
			...options,
			responseCart: { ...cart, total_cost_integer: 1000, currency: 'XYZ' },
			contactDetails: { countryCode, postalCode },
		} );
		// No USD estimate for a currency without an exchange rate.
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_checkout_web_pay_transaction_success',
			{ payment_method: 'google-pay', total_cost_integer: 1000, currency: 'XYZ' }
		);
	} );

	it( 'does not record a success when the transaction fails', async () => {
		vi.mocked( recordTracksEvent ).mockClear();
		mockTransactionsEndpoint( () => [ 400, { error: 'test_error', message: 'test error' } ] );
		const submitData = {
			stripe,
			stripeConfiguration,
			paymentMethodToken: 'web-pay-token',
			name: 'test name',
			applePayFlow: 'qr_code',
		};
		await webPayProcessor( 'apple-pay', submitData, {
			...options,
			contactDetails: { countryCode, postalCode },
		} );
		expect( recordTracksEvent ).not.toHaveBeenCalledWith(
			'calypso_checkout_web_pay_transaction_success',
			expect.anything()
		);
	} );

	it( 'returns an explicit error response if the transaction fails', async () => {
		mockTransactionsEndpoint( () => [
			400,
			{
				error: 'test_error',
				message: 'test error',
			},
		] );
		const submitData = {
			stripe,
			stripeConfiguration,
			paymentMethodToken: 'web-pay-token',
			name: 'test name',
		};
		const expected = { payload: 'test error', type: 'ERROR' };
		await expect(
			webPayProcessor( 'apple-pay', submitData, {
				...options,
				contactDetails: {
					countryCode,
					postalCode,
				},
			} )
		).resolves.toStrictEqual( expected );
	} );

	it( 'sends the correct data to the endpoint with a site and one product', async () => {
		const transactionsEndpoint = mockTransactionsEndpoint( mockTransactionsSuccessResponse );
		const submitData = {
			stripe,
			stripeConfiguration,
			paymentMethodToken: 'web-pay-token',
			name: 'test name',
		};
		const expected = { payload: { success: 'true' }, type: 'SUCCESS' };
		await expect(
			webPayProcessor( 'apple-pay', submitData, {
				...options,
				siteSlug: 'example.wordpress.com',
				siteId: 1234567,
				contactDetails: {
					countryCode,
					postalCode,
				},
			} )
		).resolves.toStrictEqual( expected );
		expect( transactionsEndpoint ).toHaveBeenCalledWith( {
			...basicExpectedStripeRequest,
			cart: {
				...basicExpectedStripeRequest.cart,
				blog_id: 1234567,
				cart_key: 1234567,
				coupon: '',
			},
		} );
	} );

	it( 'sends the correct data to the endpoint with tax information', async () => {
		const transactionsEndpoint = mockTransactionsEndpoint( mockTransactionsSuccessResponse );
		const submitData = {
			stripe,
			stripeConfiguration,
			paymentMethodToken: 'web-pay-token',
			name: 'test name',
		};
		const expected = { payload: { success: 'true' }, type: 'SUCCESS' };
		await expect(
			webPayProcessor( 'apple-pay', submitData, {
				...options,
				siteSlug: 'example.wordpress.com',
				siteId: 1234567,
				contactDetails: {
					countryCode,
					postalCode,
				},
				responseCart: {
					...options.responseCart,
					tax: {
						display_taxes: true,
						location: {
							postal_code: 'pr267ry',
							country_code: 'GB',
						},
					},
				},
			} )
		).resolves.toStrictEqual( expected );
		expect( transactionsEndpoint ).toHaveBeenCalledWith( {
			...basicExpectedStripeRequest,
			cart: {
				...basicExpectedStripeRequest.cart,
				blog_id: 1234567,
				cart_key: 1234567,
				coupon: '',
				tax: { location: { postal_code: 'pr267ry', country_code: 'GB' } },
			},
		} );
	} );

	it( 'sends the correct data to the endpoint with a site and one domain product', async () => {
		const transactionsEndpoint = mockTransactionsEndpoint( mockTransactionsSuccessResponse );
		const submitData = {
			stripe,
			stripeConfiguration,
			paymentMethodToken: 'web-pay-token',
			name: 'test name',
		};
		const expected = { payload: { success: 'true' }, type: 'SUCCESS' };
		await expect(
			webPayProcessor( 'apple-pay', submitData, {
				...options,
				siteSlug: 'example.wordpress.com',
				siteId: 1234567,
				contactDetails: contactDetailsForDomain,
				responseCart: { ...cart, products: [ domainProduct ] },
				includeDomainDetails: true,
			} )
		).resolves.toStrictEqual( expected );
		expect( transactionsEndpoint ).toHaveBeenCalledWith( {
			...basicExpectedStripeRequest,
			cart: {
				...basicExpectedStripeRequest.cart,
				blog_id: 1234567,
				cart_key: 1234567,
				coupon: '',
				products: [ domainProduct ],
			},
			domain_details: basicExpectedDomainDetails,
		} );
	} );
} );
