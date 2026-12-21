/**
 * @vitest-environment jsdom
 */
// @ts-nocheck - TODO: Fix TypeScript issues
import page from '@automattic/calypso-router';
import { browserLocation } from '@automattic/calypso-url';
import { vi } from 'vitest';
import {
	addUrlToPendingPageRedirect,
	redirectThroughPending,
	getRedirectFromPendingPage,
} from '../lib/pending-page';
import { SUCCESS, ERROR, FAILURE, UNKNOWN, PROCESSING } from '../types/order-transaction';

vi.mock( '@automattic/calypso-router' );

const currentWindowOrigin = 'https://example.com';

// What a host that serves the pending page itself gives checkout.
const returnUrls = {
	getCheckoutUrl: () => `${ currentWindowOrigin }/checkout/example2.com?coupon=FOO`,
	pendingPageOrigin: null,
};

const encodedReceiptPlaceholder = encodeURIComponent( ':receiptId' );

describe( 'addUrlToPendingPageRedirect', () => {
	beforeAll( () => {
		vi.spyOn( window, 'scrollTo' ).mockImplementation( () => {} );
	} );

	it( 'returns a relative URL when in relative mode', () => {
		const finalUrl = '/foo/bar/baz';
		const siteSlug = 'example2.com';
		const orderId = '12345';
		const actual = addUrlToPendingPageRedirect( finalUrl, {
			...returnUrls,
			siteSlug,
			orderId,
			urlType: 'relative',
		} );
		expect( actual ).toEqual(
			`/checkout/thank-you/${ siteSlug }/pending/${ orderId }?redirect_to=${ encodeURIComponent(
				finalUrl
			) }&receiptId=${ encodedReceiptPlaceholder }`
		);
	} );

	it( 'returns an absolute URL when in absolute mode', () => {
		const finalUrl = '/foo/bar/baz';
		const siteSlug = 'example2.com';
		const orderId = '12345';
		const actual = addUrlToPendingPageRedirect( finalUrl, {
			...returnUrls,
			siteSlug,
			orderId,
			urlType: 'absolute',
		} );
		expect( actual ).toEqual(
			`${ currentWindowOrigin }/checkout/thank-you/${ siteSlug }/pending/${ orderId }?redirect_to=${ encodeURIComponent(
				finalUrl
			) }&receiptId=${ encodedReceiptPlaceholder }`
		);
	} );

	it( 'returns an absolute URL in default mode', () => {
		const finalUrl = '/foo/bar/baz';
		const siteSlug = 'example2.com';
		const orderId = '12345';
		const actual = addUrlToPendingPageRedirect( finalUrl, {
			...returnUrls,
			siteSlug,
			orderId,
		} );
		expect( actual ).toEqual(
			`${ currentWindowOrigin }/checkout/thank-you/${ siteSlug }/pending/${ orderId }?redirect_to=${ encodeURIComponent(
				finalUrl
			) }&receiptId=${ encodedReceiptPlaceholder }`
		);
	} );

	it( 'returns a no-site URL if no siteSlug is provided', () => {
		const finalUrl = '/foo/bar/baz';
		const orderId = '12345';
		const actual = addUrlToPendingPageRedirect( finalUrl, {
			...returnUrls,
			orderId,
		} );
		expect( actual ).toEqual(
			`${ currentWindowOrigin }/checkout/thank-you/no-site/pending/${ orderId }?redirect_to=${ encodeURIComponent(
				finalUrl
			) }&receiptId=${ encodedReceiptPlaceholder }`
		);
	} );

	it( 'returns a no-site URL and a siteSlug as `from_site_slug` if no siteSlug is provided but fromSiteSlug is provided', () => {
		const finalUrl = '/foo/bar/baz';
		const orderId = '12345';
		const fromSiteSlug = 'myJetpack.site';
		const actual = addUrlToPendingPageRedirect( finalUrl, {
			...returnUrls,
			orderId,
			fromSiteSlug,
		} );
		expect( actual ).toEqual(
			`${ currentWindowOrigin }/checkout/thank-you/no-site/pending/${ orderId }?redirect_to=${ encodeURIComponent(
				finalUrl
			) }&receiptId=${ encodedReceiptPlaceholder }&from_site_slug=${ fromSiteSlug }`
		);
	} );

	it( 'returns a order ID placeholder when no order ID is provided', () => {
		const finalUrl = '/foo/bar/baz';
		const siteSlug = 'example2.com';
		const actual = addUrlToPendingPageRedirect( finalUrl, {
			...returnUrls,
			siteSlug,
		} );
		expect( actual ).toEqual(
			`${ currentWindowOrigin }/checkout/thank-you/${ siteSlug }/pending/:orderId?redirect_to=${ encodeURIComponent(
				finalUrl
			) }&receiptId=${ encodedReceiptPlaceholder }`
		);
	} );

	it( 'returns a receipt ID as `receiptId` if provided', () => {
		const finalUrl = '/foo/bar/baz';
		const siteSlug = 'example2.com';
		const receiptId = 1234;
		const actual = addUrlToPendingPageRedirect( finalUrl, {
			...returnUrls,
			siteSlug,
			receiptId,
		} );
		expect( actual ).toEqual(
			`${ currentWindowOrigin }/checkout/thank-you/${ siteSlug }/pending/:orderId?redirect_to=${ encodeURIComponent(
				finalUrl
			) }&receiptId=${ receiptId }`
		);
	} );

	it( 'returns a URL with Gravatar domain parameter', () => {
		const finalUrl = '/foo/bar/baz';
		const siteSlug = 'no-site';
		const orderId = '12345';
		const actual = addUrlToPendingPageRedirect( finalUrl, {
			...returnUrls,
			siteSlug,
			orderId,
			urlType: 'relative',
			isGravatarDomain: true,
		} );
		expect( actual ).toEqual(
			`/checkout/thank-you/${ siteSlug }/pending/${ orderId }?redirect_to=${ encodeURIComponent(
				finalUrl
			) }&receiptId=${ encodedReceiptPlaceholder }&isGravatarDomain=1`
		);
	} );
	it( 'returns an absolute URL on the pending page origin the host gives, even in relative mode', () => {
		const finalUrl = '/foo/bar/baz';
		const siteSlug = 'example2.com';
		const orderId = '12345';
		const actual = addUrlToPendingPageRedirect( finalUrl, {
			...returnUrls,
			pendingPageOrigin: 'https://wordpress.com',
			siteSlug,
			orderId,
			urlType: 'relative',
		} );
		expect( actual ).toEqual(
			`https://wordpress.com/checkout/thank-you/${ siteSlug }/pending/${ orderId }?redirect_to=${ encodeURIComponent(
				finalUrl
			) }&receiptId=${ encodedReceiptPlaceholder }`
		);
	} );

	it( 'preserves signed Pressable SUCCESS bytes through pending and receipt completion', () => {
		const successUrl =
			'https://my.pressable.com/titan_email/checkout_return?agency_id=42&checkout_status=SUCCESS&signature=a%2Bb%2fc%3D';
		const pendingUrl = addUrlToPendingPageRedirect( successUrl, {
			...returnUrls,
			pendingPageOrigin: 'https://wordpress.com',
		} );
		const redirectTo = new URL( pendingUrl ).searchParams.get( 'redirect_to' );
		expect( redirectTo ).toBe( successUrl );
		expect(
			getRedirectFromPendingPage( { isLoadingOrder: false, receiptId: 12345, redirectTo } )
		).toEqual( { url: successUrl } );
	} );
} );

describe( 'redirectThroughPending', () => {
	beforeEach( () => {
		vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
	} );

	afterEach( () => {
		vi.restoreAllMocks();
	} );

	it( 'navigates to a relative URL when source is relative', () => {
		const redirectSpy = vi.fn();
		vi.mocked( page ).mockImplementation( redirectSpy );
		const finalUrl = '/foo/bar/baz';
		const siteSlug = 'example2.com';
		const orderId = '12345';
		redirectThroughPending( finalUrl, {
			...returnUrls,
			siteSlug,
			orderId,
		} );
		expect( redirectSpy ).toHaveBeenCalledWith(
			`/checkout/thank-you/${ siteSlug }/pending/${ orderId }?redirect_to=${ encodeURIComponent(
				finalUrl
			) }&receiptId=${ encodedReceiptPlaceholder }`
		);
	} );

	it( 'navigates to an absolute URL when in absolute mode', () => {
		const finalUrl = 'https://wordpress.com/foo/bar/baz';
		const siteSlug = 'example2.com';
		const orderId = '12345';
		redirectThroughPending( finalUrl, {
			...returnUrls,
			siteSlug,
			orderId,
		} );
		expect( browserLocation.assign ).toHaveBeenCalledWith(
			`${ currentWindowOrigin }/checkout/thank-you/${ siteSlug }/pending/${ orderId }?redirect_to=${ encodeURIComponent(
				finalUrl
			) }&receiptId=${ encodedReceiptPlaceholder }`
		);
	} );
} );

describe( 'getRedirectFromPendingPage', () => {
	it( 'returns a simple relative url if there is also a receipt', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo: '/home',
			receiptId: 12345,
		} );
		expect( actual ).toEqual( { url: '/home' } );
	} );

	it( 'returns the thank-you page when the redirect is a bare root', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo: '/',
			receiptId: 12345,
			siteSlug: 'example.com',
		} );
		expect( actual ).toEqual( { url: '/checkout/thank-you/example.com/12345' } );
	} );

	it( 'returns the thank-you page when the bare root carries a query or hash', () => {
		expect(
			getRedirectFromPendingPage( {
				isLoadingOrder: false,
				redirectTo: '/?checkout_type=unified',
				receiptId: 12345,
				siteSlug: 'example.com',
			} )
		).toEqual( { url: '/checkout/thank-you/example.com/12345?checkout_type=unified' } );

		expect(
			getRedirectFromPendingPage( {
				isLoadingOrder: false,
				redirectTo: '/#section',
				receiptId: 12345,
				siteSlug: 'example.com',
			} )
		).toEqual( { url: '/checkout/thank-you/example.com/12345#section' } );
	} );

	it( 'returns a Studio url with the receipt interpolated', () => {
		expect(
			getRedirectFromPendingPage( {
				isLoadingOrder: false,
				redirectTo: 'https://app.wordpress.studio/purchase-complete?receipt=:receiptId',
				receiptId: 12345,
			} )
		).toEqual( { url: 'https://app.wordpress.studio/purchase-complete?receipt=12345' } );
	} );

	it( 'falls back to the thank-you page for a host that only starts with a Studio host', () => {
		expect(
			getRedirectFromPendingPage( {
				isLoadingOrder: false,
				redirectTo: 'https://wordpress.studio.example.com/?receipt=:receiptId',
				receiptId: 12345,
			} )
		).toEqual( { url: '/checkout/thank-you/no-site/12345' } );
	} );

	it( 'returns a url on the certification site as is', () => {
		const redirectTo = 'https://wordpresscertifications.com/exam/?status=paid&step=1';
		expect(
			getRedirectFromPendingPage( {
				isLoadingOrder: false,
				redirectTo,
				receiptId: 12345,
			} )
		).toEqual( { url: redirectTo } );
	} );

	it( 'falls back to the thank-you page for a host that only starts with the certification site', () => {
		expect(
			getRedirectFromPendingPage( {
				isLoadingOrder: false,
				redirectTo: 'https://wordpresscertifications.com.example.com/',
				receiptId: 12345,
			} )
		).toEqual( { url: '/checkout/thank-you/no-site/12345' } );
	} );

	it( 'returns the gift thank-you url with the receipt interpolated', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo: '/checkout/thank-you/wpcom-gift/:receiptId',
			receiptId: 12345,
		} );
		expect( actual ).toEqual( { url: '/checkout/thank-you/wpcom-gift/12345' } );
	} );

	it( 'returns the gift thank-you url with the receipt from a successful order', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo: '/checkout/thank-you/wpcom-gift/:receiptId',
			transaction: {
				orderId: 1,
				userId: 1,
				receiptId: 12345,
				processingStatus: SUCCESS,
			},
		} );
		expect( actual ).toEqual( { url: '/checkout/thank-you/wpcom-gift/12345' } );
	} );

	it( 'returns a receipt interpolated relative url if there is also a receipt', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo: '/home/:receiptId',
			receiptId: 12345,
		} );
		expect( actual ).toEqual( { url: '/home/12345' } );
	} );

	it( 'preserves Studio query args while interpolating the receipt id', () => {
		const studioSiteId = 'b419d647-95e0-4b32-95fc-6ee255aa465d';
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo: `/checkout/thank-you/example.com/:receiptId?studioSiteId=${ studioSiteId }&studioReturnTo=publish-site`,
			receiptId: 12345,
			siteSlug: 'example.com',
		} );
		expect( actual ).toEqual( {
			url: `/checkout/thank-you/example.com/12345?studioSiteId=${ studioSiteId }&studioReturnTo=publish-site`,
		} );
	} );

	it( 'returns a simple absolute url if it is allowed and there is also a receipt', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo: 'https://wordpress.com/home',
			receiptId: 12345,
		} );
		expect( actual ).toEqual( { url: 'https://wordpress.com/home' } );
	} );

	it( 'blocks a lookalike Pressable hostname after successful payment', () => {
		expect(
			getRedirectFromPendingPage( {
				isLoadingOrder: false,
				receiptId: 12345,
				redirectTo: 'https://my.pressable.com.evil.test/titan_email/checkout_return',
			} )
		).toEqual( { url: '/checkout/thank-you/no-site/12345' } );
	} );

	it( 'returns a simple absolute url if it matches the siteSlug and there is also a receipt', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo: 'https://example.com/home',
			receiptId: 12345,
			siteSlug: 'example.com',
		} );
		expect( actual ).toEqual( { url: 'https://example.com/home' } );
	} );

	it( 'returns a simple absolute url if it matches the `fromSiteSlug` and there is no `siteSlug` and the receipt has loaded', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo: 'https://example.com/wp-admin/pamin.php?page=jetpack&connect_url_redirect',
			receiptId: 12345,
			fromSiteSlug: 'example.com',
			receipt: { id: 12345, items: [] },
		} );
		expect( actual ).toEqual( {
			url: 'https://example.com/wp-admin/pamin.php?page=jetpack&connect_url_redirect',
		} );
	} );

	it( 'returns a generic no-site url for an absolute url matching only the `fromSiteSlug` if the receipt has not loaded', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo: 'https://evil.example.com/',
			receiptId: 1,
			fromSiteSlug: 'evil.example.com',
		} );
		expect( actual ).toEqual( { url: '/checkout/thank-you/no-site/1' } );
	} );

	it( 'returns a simple absolute url if it matches the `fromSiteSlug` and the transaction succeeded', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			orderId: 1234,
			transaction: { processingStatus: SUCCESS, receiptId: 12345 },
			redirectTo: 'https://example.com/wp-admin/admin.php?page=jetpack',
			fromSiteSlug: 'example.com',
		} );
		expect( actual ).toEqual( { url: 'https://example.com/wp-admin/admin.php?page=jetpack' } );
	} );

	it( 'returns a receipt interpolated absolute url if it is allowed and there is also a receipt', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo: 'https://wordpress.com/home/:receiptId',
			receiptId: 12345,
		} );
		expect( actual ).toEqual( { url: 'https://wordpress.com/home/12345' } );
	} );

	it( 'returns the agency dashboard url with the receipt interpolated if there is also a receipt', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo: 'https://agencies-beta.automattic.com/purchases?receipt_id=:receiptId',
			receiptId: 12345,
		} );
		expect( actual ).toEqual( {
			url: 'https://agencies-beta.automattic.com/purchases?receipt_id=12345',
		} );
	} );

	it( 'returns a generic no-site url for an absolute url if it is not allowed and there is also a receipt', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo: 'https://example.com/home',
			receiptId: 12345,
		} );
		expect( actual ).toEqual( { url: '/checkout/thank-you/no-site/12345' } );
	} );

	it.each( [
		'//example.com/home',
		'/\\example.com/home',
		'/\t/example.com/home',
		'\\/example.com',
	] )( 'returns a generic no-site url for the scheme-relative url %o', ( redirectTo ) => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo,
			receiptId: 12345,
		} );
		expect( actual ).toEqual( { url: '/checkout/thank-you/no-site/12345' } );
	} );

	it( 'returns a generic url with a site for an absolute url if it is not allowed and there is also a receipt and a site', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo: 'https://example.com/home',
			receiptId: 12345,
			siteSlug: 'foo.bar',
		} );
		expect( actual ).toEqual( { url: '/checkout/thank-you/foo.bar/12345' } );
	} );

	it( 'returns a no-site generic url if there is no receipt and no order and no site', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo: '/home',
		} );
		expect( actual ).toEqual( { url: '/checkout/thank-you/no-site/unknown-receipt' } );
	} );

	it( 'returns a generic url with a site if there is no receipt and no order and a site', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo: '/home',
			siteSlug: 'example.com',
		} );
		expect( actual ).toEqual( { url: '/checkout/thank-you/example.com/unknown-receipt' } );
	} );

	it( 'returns a simple success url if the transaction is successful', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo: '/home',
			siteSlug: 'example.com',
			transaction: {
				orderId: 1,
				userId: 1,
				receiptId: 1234,
				processingStatus: SUCCESS,
			},
		} );
		expect( actual ).toEqual( { url: '/home' } );
	} );

	it( 'returns a success url with interpolated receipt if the transaction is successful', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo: '/home/:receiptId',
			siteSlug: 'example.com',
			transaction: {
				orderId: 1,
				userId: 1,
				receiptId: 1234,
				processingStatus: SUCCESS,
			},
		} );
		expect( actual ).toEqual( { url: '/home/1234' } );
	} );

	it( 'returns a generic url if the transaction is successful and the url is not allowed', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo: 'https://foo.bar/home/:receiptId',
			siteSlug: 'example.com',
			transaction: {
				orderId: 1,
				userId: 1,
				receiptId: 1234,
				processingStatus: SUCCESS,
			},
		} );
		expect( actual ).toEqual( { url: '/checkout/thank-you/example.com/1234' } );
	} );

	it( 'returns a purchase-id interpolated url if the transaction is successful and a purchaseId is provided', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo: 'https://wordpress.com/me/billing/purchases/:purchaseId?upgraded=true',
			siteSlug: 'example.com',
			purchaseId: 9876,
			transaction: {
				orderId: 1,
				userId: 1,
				receiptId: 1234,
				processingStatus: SUCCESS,
			},
		} );
		expect( actual ).toEqual( {
			url: 'https://wordpress.com/me/billing/purchases/9876?upgraded=true',
		} );
	} );

	it( 'falls back to the default thank-you URL if the URL needs a purchaseId but none is resolved', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo: 'https://wordpress.com/me/billing/purchases/:purchaseId?upgraded=true',
			siteSlug: 'example.com',
			transaction: {
				orderId: 1,
				userId: 1,
				receiptId: 1234,
				processingStatus: SUCCESS,
			},
		} );
		expect( actual ).toEqual( { url: '/checkout/thank-you/example.com/1234' } );
	} );

	it( 'interpolates both receiptId and purchaseId when both placeholders are present', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo: 'https://wordpress.com/done/:receiptId/:purchaseId',
			siteSlug: 'example.com',
			purchaseId: 9876,
			transaction: {
				orderId: 1,
				userId: 1,
				receiptId: 1234,
				processingStatus: SUCCESS,
			},
		} );
		expect( actual ).toEqual( { url: 'https://wordpress.com/done/1234/9876' } );
	} );

	it( 'interpolates a purchaseId on the receipt-only path (no transaction)', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo: 'https://wordpress.com/me/billing/purchases/:purchaseId?upgraded=true',
			receiptId: 12345,
			purchaseId: 9876,
		} );
		expect( actual ).toEqual( {
			url: 'https://wordpress.com/me/billing/purchases/9876?upgraded=true',
		} );
	} );

	it( 'returns a saas redirect url if saas redirect url is not empty', () => {
		const url = 'https://vendor-app-url.com/thank-you-page/?intent-id=234234';

		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			saasRedirectUrl: url,
		} );
		expect( actual ).toEqual( { url: url } );
	} );

	it( 'returns a failure url if the transaction has an error and there is a receipt', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			receiptId: 12345,
			redirectTo: '/home',
			siteSlug: 'example.com',
			transaction: {
				orderId: 1,
				userId: 1,
				processingStatus: ERROR,
			},
		} );
		expect( actual ).toEqual( { url: '/checkout/failed-purchases', isError: true } );
	} );

	it( 'returns nothing if the transaction is loading and there is a receipt', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: true,
			receiptId: 12345,
			redirectTo: '/home',
			siteSlug: 'example.com',
		} );
		expect( actual ).toBeUndefined();
	} );

	it( 'returns a failure url if the transaction has an error', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo: '/home',
			siteSlug: 'example.com',
			transaction: {
				orderId: 1,
				userId: 1,
				processingStatus: ERROR,
			},
		} );
		expect( actual ).toEqual( { url: '/checkout/failed-purchases', isError: true } );
	} );

	it( 'returns a checkout url if the transaction fails', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo: '/home',
			siteSlug: 'example.com',
			transaction: {
				orderId: 1,
				userId: 1,
				processingStatus: FAILURE,
			},
		} );
		expect( actual ).toEqual( { url: '/checkout/example.com', isError: true } );
	} );

	it( 'returns a failure url if the transaction has an error and there is no site', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo: '/home',
			transaction: {
				orderId: 1,
				userId: 1,
				processingStatus: ERROR,
			},
		} );
		expect( actual ).toEqual( { url: '/checkout/failed-purchases', isError: true } );
	} );

	it( 'returns a checkout url if the transaction fails and there is no site', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo: '/home',
			transaction: {
				orderId: 1,
				userId: 1,
				processingStatus: FAILURE,
			},
		} );
		expect( actual ).toEqual( { url: '/checkout/no-site', isError: true } );
	} );

	it( 'returns a checkout url if the transaction is unknown', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo: '/home',
			siteSlug: 'example.com',
			transaction: {
				orderId: 1,
				userId: 1,
				processingStatus: UNKNOWN,
			},
		} );
		expect( actual ).toEqual( { url: '/checkout/example.com', isUnknown: true } );
	} );

	it( 'returns a checkout url if the transaction is unknown and there is no site', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo: '/home',
			transaction: {
				orderId: 1,
				userId: 1,
				processingStatus: UNKNOWN,
			},
		} );
		expect( actual ).toEqual( { url: '/checkout/no-site', isUnknown: true } );
	} );

	it( 'returns nothing if the transaction is not complete', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo: '/home',
			transaction: {
				orderId: 1,
				userId: 1,
				processingStatus: PROCESSING,
			},
		} );
		expect( actual ).toBeUndefined();
	} );

	it( 'returns a url with preserved query params if there is a receipt', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo: '/checkout/thank-you/12345/67890?checkout_type=unified',
			receiptId: 67890,
		} );
		expect( actual ).toEqual( { url: '/checkout/thank-you/12345/67890?checkout_type=unified' } );
	} );

	it( 'returns a url with preserved query params if the transaction is successful', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo: '/checkout/thank-you/12345/:receiptId?checkout_type=unified',
			siteSlug: 'example.com',
			transaction: {
				orderId: 1,
				userId: 1,
				receiptId: 67890,
				processingStatus: SUCCESS,
			},
		} );
		expect( actual ).toEqual( { url: '/checkout/thank-you/12345/67890?checkout_type=unified' } );
	} );

	it( 'returns a url with multiple preserved query params if there is a receipt', () => {
		const actual = getRedirectFromPendingPage( {
			isLoadingOrder: false,
			redirectTo: '/checkout/thank-you/12345/67890?checkout_type=unified&source=paid-media',
			receiptId: 67890,
		} );
		expect( actual ).toEqual( {
			url: '/checkout/thank-you/12345/67890?checkout_type=unified&source=paid-media',
		} );
	} );
} );
