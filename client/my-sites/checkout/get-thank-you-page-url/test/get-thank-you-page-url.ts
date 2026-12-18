/**
 * This is required to prevent "ReferenceError: window is not defined"
 * @vitest-environment jsdom
 */
// @ts-nocheck - TODO: Fix TypeScript issues

import config from '@automattic/calypso-config';
import {
	JETPACK_REDIRECT_URL,
	GOOGLE_WORKSPACE_BUSINESS_STARTER_YEARLY,
	PLAN_BLOGGER,
	PLAN_BUSINESS,
	PLAN_ECOMMERCE,
	PLAN_PERSONAL,
	redirectCheckoutToWpAdmin,
	TITAN_MAIL_MONTHLY_SLUG,
	WPCOM_DIFM_LITE,
	PLAN_100_YEARS,
} from '@automattic/calypso-products';
import { NEWSLETTER_FLOW } from '@automattic/onboarding';
import {
	getEmptyResponseCart,
	getEmptyResponseCartProduct,
	ResponseCart,
	CartKey,
} from '@automattic/shopping-cart';
import { type Mock, vi } from 'vitest';
import { getDashboardFromQuery } from 'calypso/dashboard/app/routing';
import isJetpackCloud from 'calypso/lib/jetpack/is-jetpack-cloud';
import { addQueryArgs } from 'calypso/lib/url';
import getThankYouPageUrl, {
	getAllowedExternalRedirectHosts,
} from 'calypso/my-sites/checkout/get-thank-you-page-url';

vi.mock( 'calypso/lib/jetpack/is-jetpack-cloud', () => ( { default: vi.fn() } ) );
vi.mock( '@automattic/calypso-products', async () => ( {
	...( ( await vi.importActual< typeof import( '@automattic/calypso-products' ) >(
		'@automattic/calypso-products'
	) ) as object ),
	redirectCheckoutToWpAdmin: vi.fn(),
} ) );
vi.mock( 'calypso/dashboard/app/routing', () => ( {
	getDashboardFromQuery: vi.fn(),
} ) );
vi.mock( '@automattic/calypso-config', async () => {
	const { default: actualConfigFn } = await vi.importActual<
		typeof import( '@automattic/calypso-config' )
	>( '@automattic/calypso-config' );
	const configFn = vi.fn( ( key ) => actualConfigFn( key ) );
	// Preserve attached methods (isEnabled, enable, disable, etc.) so consumers
	// like `config.isEnabled(...)` keep working through the spy.
	Object.assign( configFn, actualConfigFn );
	return { ...configFn, default: configFn };
} );

const samplePurchaseId = 12342424241;

function getMockCart(): ResponseCart {
	return { ...getEmptyResponseCart(), cart_key: 12345 };
}

const defaultArgs = {
	getUrlFromCookie: vi.fn( () => undefined ),
	saveUrlToCookie: vi.fn(),
};

describe( 'getThankYouPageUrl', () => {
	beforeEach( () => {
		vi.mocked( isJetpackCloud ).mockReturnValue( false );
		vi.mocked( redirectCheckoutToWpAdmin ).mockReturnValue( false );
		vi.mocked( getDashboardFromQuery ).mockReturnValue( undefined );
	} );

	afterEach( () => {
		window.history.replaceState( null, '', '/' );
	} );

	it.each( [ 'no-user', 'no-site' ] )(
		'keeps domain signup on the receipt thank-you route for cart %s',
		( cartKey ) => {
			const cart = {
				...getEmptyResponseCart(),
				cart_key: cartKey,
				products: [
					{
						...getEmptyResponseCartProduct(),
						product_slug: 'domain_reg',
						is_domain_registration: true,
						meta: 'example.com',
					},
				],
			};
			expect(
				getThankYouPageUrl( {
					...defaultArgs,
					siteSlug: 'no-site',
					sitelessCheckoutType: 'domainonly',
					cart,
				} )
			).toBe( '/checkout/thank-you/no-site/:receiptId' );
		}
	);

	it( 'redirects to the root page when no site is set', () => {
		const url = getThankYouPageUrl( defaultArgs );
		expect( url ).toBe( '/' );
	} );

	it( 'redirects to the thank-you page with a purchase id when a site and purchaseId is set', () => {
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			purchaseId: samplePurchaseId,
		} );
		expect( url ).toBe( `/checkout/thank-you/foo.bar/${ samplePurchaseId }` );
	} );

	it( 'redirects to the thank-you page with a receipt id when a site and receiptId is set as a string', () => {
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			receiptId: String( samplePurchaseId ),
		} );
		expect( url ).toBe( `/checkout/thank-you/foo.bar/${ samplePurchaseId }` );
	} );

	it( 'redirects to the thank-you page with a receipt id when a site and receiptId is set', () => {
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			receiptId: samplePurchaseId,
		} );
		expect( url ).toBe( `/checkout/thank-you/foo.bar/${ samplePurchaseId }` );
	} );

	it( 'redirects to the receipt page with a placeholder id when a site and orderId is set', () => {
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
		} );
		expect( url ).toBe( '/checkout/thank-you/foo.bar/:receiptId' );
	} );

	it( 'redirects to the thank-you page with a placeholder receipt id when a site but no orderId is set and the cart contains the personal plan', () => {
		const cart = {
			...getMockCart(),
			products: [
				{
					...getEmptyResponseCartProduct(),
					product_slug: 'personal-bundle',
				},
			],
		};
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			cart,
		} );
		expect( url ).toBe( '/checkout/thank-you/foo.bar/:receiptId' );
	} );

	it( 'redirects to the thank-you page with a placeholder receiptId with a site when the cart is not empty but there is no receipt id', () => {
		const cart = {
			...getMockCart(),
			products: [ { ...getEmptyResponseCartProduct(), id: 'something' } ],
		};
		const url = getThankYouPageUrl( { ...defaultArgs, siteSlug: 'foo.bar', cart } );
		expect( url ).toBe( '/checkout/thank-you/foo.bar/:receiptId' );
	} );

	it( 'redirects to the thank-you page with a feature when a site, a purchase id, and a valid feature is set', () => {
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			feature: 'all-free-features',
			purchaseId: samplePurchaseId,
		} );
		expect( url ).toBe(
			`/checkout/thank-you/features/all-free-features/foo.bar/${ samplePurchaseId }`
		);
	} );

	it( 'redirects to the thank-you page with a feature when a site, a receipt id, and a valid feature is set', () => {
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			feature: 'all-free-features',
			receiptId: samplePurchaseId,
		} );
		expect( url ).toBe(
			`/checkout/thank-you/features/all-free-features/foo.bar/${ samplePurchaseId }`
		);
	} );

	it( 'redirects to the thank-you feature page with a feature when a site, an order id, and a valid feature is set', () => {
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			feature: 'all-free-features',
		} );
		expect( url ).toBe( '/checkout/thank-you/features/all-free-features/foo.bar/:receiptId' );
	} );

	it( 'redirects to the thank-you page with a feature when a site and a valid feature is set with no receipt but the cart is not empty', () => {
		const cart = {
			...getMockCart(),
			products: [
				{
					...getEmptyResponseCartProduct(),
					id: 'something',
				},
			],
		};
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			feature: 'all-free-features',
			cart,
		} );
		expect( url ).toBe( '/checkout/thank-you/features/all-free-features/foo.bar/:receiptId' );
	} );

	it( 'redirects to the thank-you page without a feature when a site, a purchase id, and an invalid feature is set', () => {
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			feature: 'fake-key',
			purchaseId: samplePurchaseId,
		} );
		expect( url ).toBe( `/checkout/thank-you/foo.bar/${ samplePurchaseId }` );
	} );

	it( 'redirects to the Jetpack Redirect API if checkout is on Jetpack Cloud and there is a non-atomic jetpack product', () => {
		vi.mocked( isJetpackCloud ).mockReturnValue( true );
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			purchaseId: samplePurchaseId,
			isJetpackNotAtomic: true,
			productAliasFromUrl: 'jetpack_backup_daily',
		} );
		expect( url ).toBe(
			`${ JETPACK_REDIRECT_URL }&site=foo.bar&query=product%3Djetpack_backup_daily%26thank-you%3Dtrue`
		);
	} );

	it( 'redirects to the Jetpack Redirect API if checkout is on Jetpack Cloud and there is a non-atomic jetpack product in the cart', () => {
		vi.mocked( isJetpackCloud ).mockReturnValue( true );
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			purchaseId: samplePurchaseId,
			isJetpackNotAtomic: true,
			cart: {
				...getMockCart(),
				products: [
					{
						...getEmptyResponseCartProduct(),
						product_slug: 'jetpack_backup_realtime',
					},
				],
			},
		} );
		expect( url ).toBe(
			`${ JETPACK_REDIRECT_URL }&site=foo.bar&query=product%3Djetpack_backup_realtime%26thank-you%3Dtrue`
		);
	} );

	it( 'redirects to the Jetpack Redirect API if checkout is on Jetpack Cloud and there is a non-atomic Jetpack Security plan', () => {
		vi.mocked( isJetpackCloud ).mockReturnValue( true );
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			purchaseId: samplePurchaseId,
			isJetpackNotAtomic: true,
			productAliasFromUrl: 'jetpack_security_daily_monthly',
		} );
		expect( url ).toBe(
			`${ JETPACK_REDIRECT_URL }&site=foo.bar&query=product%3Djetpack_security_daily_monthly%26thank-you%3Dtrue`
		);
	} );

	it( 'redirects to the Jetpack Redirect API if checkout is on Jetpack Cloud and there is a non-atomic Jetpack Security plan is in the cart', () => {
		vi.mocked( isJetpackCloud ).mockReturnValue( true );
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			purchaseId: samplePurchaseId,
			isJetpackNotAtomic: true,
			cart: {
				...getMockCart(),
				products: [
					{
						...getEmptyResponseCartProduct(),
						product_slug: 'jetpack_security_daily',
					},
				],
			},
		} );
		expect( url ).toBe(
			`${ JETPACK_REDIRECT_URL }&site=foo.bar&query=product%3Djetpack_security_daily%26thank-you%3Dtrue`
		);
	} );

	it( 'redirects to the Jetpack Redirect API if checkout is on Jetpack Cloud and there is a non-atomic Jetpack Complete plan is in the cart', () => {
		vi.mocked( isJetpackCloud ).mockReturnValue( true );
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			purchaseId: samplePurchaseId,
			isJetpackNotAtomic: true,
			cart: {
				...getMockCart(),
				products: [
					{
						...getEmptyResponseCartProduct(),
						product_slug: 'jetpack_complete',
					},
				],
			},
		} );
		expect( url ).toBe(
			`${ JETPACK_REDIRECT_URL }&site=foo.bar&query=product%3Djetpack_complete%26thank-you%3Dtrue`
		);
	} );

	it( 'redirects to the sites wp-admin if checkout is on Jetpack Cloud and if redirectCheckoutToWpAdmin() flag is true and there is a non-atomic jetpack product and adminPageRedirect is omitted', () => {
		vi.mocked( isJetpackCloud ).mockReturnValue( true );
		vi.mocked( redirectCheckoutToWpAdmin ).mockReturnValue( true );
		const adminUrl = 'https://my.site/wp-admin/';
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			isJetpackNotAtomic: true,
			cart: {
				...getMockCart(),
				products: [
					{
						...getEmptyResponseCartProduct(),
						product_slug: 'jetpack_complete',
					},
				],
			},
			adminUrl,
		} );
		expect( url ).toBe( 'https://my.site/wp-admin/admin.php?page=my-jetpack' );
	} );

	it.each( [ 'jetpack_pro_yearly', 'jetpack_pro_bi_yearly' ] )(
		'redirects to My Jetpack if checkout is on Jetpack Cloud and if redirectCheckoutToWpAdmin() flag is true and %s is in the cart',
		( productSlug ) => {
			vi.mocked( isJetpackCloud ).mockReturnValue( true );
			vi.mocked( redirectCheckoutToWpAdmin ).mockReturnValue( true );
			const url = getThankYouPageUrl( {
				...defaultArgs,
				siteSlug: 'foo.bar',
				isJetpackNotAtomic: true,
				cart: {
					...getMockCart(),
					products: [
						{
							...getEmptyResponseCartProduct(),
							product_slug: productSlug,
						},
					],
				},
				adminUrl: 'https://my.site/wp-admin/',
			} );
			expect( url ).toBe( 'https://my.site/wp-admin/admin.php?page=my-jetpack' );
		}
	);

	it( 'redirects to the sites wp-admin with adminPageRedirect if checkout is on Jetpack Cloud and if redirectCheckoutToWpAdmin() flag is true and there is a non-atomic jetpack product and adminPageRedirect is supplied', () => {
		vi.mocked( isJetpackCloud ).mockReturnValue( true );
		vi.mocked( redirectCheckoutToWpAdmin ).mockReturnValue( true );
		const adminUrl = 'https://my.site/wp-admin/';
		const adminPageRedirect = 'admin.php?page=jetpack-backup';
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			isJetpackNotAtomic: true,
			cart: {
				...getMockCart(),
				products: [
					{
						...getEmptyResponseCartProduct(),
						product_slug: 'jetpack_complete',
					},
				],
			},
			adminUrl,
			adminPageRedirect,
		} );
		expect( url ).toBe( 'https://my.site/wp-admin/admin.php?page=jetpack-backup' );
	} );

	it( 'redirects to the sites wp-admin if checkout is on Jetpack Cloud and if redirectCheckoutToWpAdmin() flag is true and there is a non-atomic jetpack product and redirectTo is defined', () => {
		vi.mocked( isJetpackCloud ).mockReturnValue( true );
		vi.mocked( redirectCheckoutToWpAdmin ).mockReturnValue( true );
		const adminUrl = 'https://my.site/wp-admin/';
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			isJetpackNotAtomic: true,
			cart: {
				...getMockCart(),
				products: [
					{
						...getEmptyResponseCartProduct(),
						product_slug: 'jetpack_complete',
					},
				],
			},
			adminUrl,
			redirectTo: 'admin.php?page=some-page',
		} );
		expect( url ).toBe( 'https://my.site/wp-admin/admin.php?page=some-page' );
	} );

	it( 'redirects to the plans page with thank-you query string if there is a non-atomic jetpack product', () => {
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			purchaseId: samplePurchaseId,
			isJetpackNotAtomic: true,
			productAliasFromUrl: 'jetpack_backup_daily',
		} );
		expect( url ).toBe( '/plans/my-plan/foo.bar?thank-you=true&product=jetpack_backup_daily' );
	} );

	it( 'redirects to the plans page with thank-you query string if there is a non-atomic jetpack product in the cart', () => {
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			purchaseId: samplePurchaseId,
			isJetpackNotAtomic: true,
			cart: {
				...getMockCart(),
				products: [
					{
						...getEmptyResponseCartProduct(),
						product_slug: 'jetpack_backup_realtime',
					},
				],
			},
		} );
		expect( url ).toBe( '/plans/my-plan/foo.bar?thank-you=true&product=jetpack_backup_realtime' );
	} );

	it( 'redirects to the plans page with thank-you query string if there is the non-atomic Jetpack Security plan', () => {
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			purchaseId: samplePurchaseId,
			isJetpackNotAtomic: true,
			productAliasFromUrl: 'jetpack_security_daily_monthly',
		} );
		expect( url ).toBe(
			'/plans/my-plan/foo.bar?thank-you=true&product=jetpack_security_daily_monthly'
		);
	} );

	it( 'redirects to the plans page with thank-you query string if non-atomic Jetpack Security plan is in the cart', () => {
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			purchaseId: samplePurchaseId,
			isJetpackNotAtomic: true,
			cart: {
				...getMockCart(),
				products: [
					{
						...getEmptyResponseCartProduct(),
						product_slug: 'jetpack_security_daily',
					},
				],
			},
		} );
		expect( url ).toBe( '/plans/my-plan/foo.bar?thank-you=true&product=jetpack_security_daily' );
	} );

	it( 'redirects to the plans page with thank-you query string if non-atomic Jetpack Complete plan is in the cart', () => {
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			purchaseId: samplePurchaseId,
			isJetpackNotAtomic: true,
			cart: {
				...getMockCart(),
				products: [
					{
						...getEmptyResponseCartProduct(),
						product_slug: 'jetpack_complete',
					},
				],
			},
		} );
		expect( url ).toBe( '/plans/my-plan/foo.bar?thank-you=true&product=jetpack_complete' );
	} );

	it( 'redirects to the plans page with thank-you query string and jetpack onboarding if there is a non-atomic legacy jetpack plan in the cart', () => {
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			purchaseId: samplePurchaseId,
			isJetpackNotAtomic: true,
			cart: {
				...getMockCart(),
				products: [
					{
						...getEmptyResponseCartProduct(),
						product_slug: 'jetpack_premium',
					},
				],
			},
		} );
		expect( url ).toBe( '/plans/my-plan/foo.bar?thank-you=true&install=all' );
	} );

	it( 'redirects to the plans page with thank-you query string and jetpack onboarding if there is a non-atomic jetpack plan', () => {
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			purchaseId: samplePurchaseId,
			isJetpackNotAtomic: true,
		} );
		expect( url ).toBe( '/plans/my-plan/foo.bar?thank-you=true&install=all' );
	} );

	it( 'redirects to the plans page with thank-you query string and jetpack onboarding if there is a non-atomic jetpack plan even if there is a feature', () => {
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			purchaseId: samplePurchaseId,
			feature: 'all-free-features',
			isJetpackNotAtomic: true,
		} );
		expect( url ).toBe( '/plans/my-plan/foo.bar?thank-you=true&install=all' );
	} );

	it( 'redirects to the afterPurchaseUrl from a cart item if set', () => {
		const cart = {
			...getMockCart(),
			products: [
				{
					...getEmptyResponseCartProduct(),
					extra: { afterPurchaseUrl: '/after/purchase/url' },
				},
			],
		};
		const url = getThankYouPageUrl( {
			...defaultArgs,
			cart,
			siteSlug: 'foo.bar',
		} );
		expect( url ).toBe( '/after/purchase/url' );
	} );

	it( 'redirects to the afterPurchaseUrl from the most recent cart item if multiple are set', () => {
		const cart = {
			...getMockCart(),
			products: [
				{
					...getEmptyResponseCartProduct(),
					product_slug: 'older_product',
					time_added_to_cart: 1617228489,
					extra: { afterPurchaseUrl: '/older/purchase/url' },
				},
				{
					...getEmptyResponseCartProduct(),
					product_slug: 'newer_product',
					time_added_to_cart: 1617228689,
					extra: { afterPurchaseUrl: '/newer/purchase/url' },
				},
			],
		};
		const url = getThankYouPageUrl( {
			...defaultArgs,
			cart,
			siteSlug: 'foo.bar',
		} );
		expect( url ).toBe( '/newer/purchase/url' );
	} );

	it( 'redirects to internal redirectTo url if set', () => {
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			redirectTo: '/foo/bar',
		} );
		expect( url ).toBe( '/foo/bar' );
	} );

	it( 'redirects to internal redirectTo url if set even if afterPurchaseUrl exists on a cart item', () => {
		const cart = {
			...getMockCart(),
			products: [
				{
					...getEmptyResponseCartProduct(),
					extra: { afterPurchaseUrl: '/after/purchase/url' },
				},
			],
		};
		const url = getThankYouPageUrl( {
			...defaultArgs,
			cart,
			siteSlug: 'foo.bar',
			redirectTo: '/foo/bar',
		} );
		expect( url ).toBe( '/foo/bar' );
	} );

	it( 'redirects to the default url if redirectTo does not start with admin_url for site', () => {
		const adminUrl = 'https://my.site/wp-admin/';
		const redirectTo = 'https://other.site/post.php?post=515';
		const url = getThankYouPageUrl( { ...defaultArgs, siteSlug: 'foo.bar', adminUrl, redirectTo } );
		expect( url ).toBe( '/checkout/thank-you/foo.bar/:receiptId' );
	} );

	it( 'redirects to external redirectTo url if it starts with admin_url for site', () => {
		const adminUrl = 'https://my.site/wp-admin/';
		const redirectTo = adminUrl + 'post.php?post=515';
		const url = getThankYouPageUrl( { ...defaultArgs, siteSlug: 'foo.bar', adminUrl, redirectTo } );
		expect( url ).toBe( redirectTo + '&action=edit&plan_upgraded=1' );
	} );

	it( 'redirects to external redirectTo url if the hostame is cloud.jetpack.com', () => {
		const adminUrl = 'https://my.site/wp-admin/';
		const redirectTo = 'https://cloud.jetpack.com/backup/foo.bar';
		const url = getThankYouPageUrl( { ...defaultArgs, siteSlug: 'foo.bar', adminUrl, redirectTo } );
		expect( url ).toBe( redirectTo );
	} );

	it( 'redirects to external redirectTo url if the hostame is jetpack.cloud.localhost', () => {
		const adminUrl = 'https://my.site/wp-admin/';
		const redirectTo = 'http://jetpack.cloud.localhost:3000/backup/foo.bar';
		const url = getThankYouPageUrl( { ...defaultArgs, siteSlug: 'foo.bar', adminUrl, redirectTo } );
		expect( url ).toBe( redirectTo );
	} );

	it( 'redirects to external redirectTo url if the hostame is jetpack.com', () => {
		const adminUrl = 'https://my.site/wp-admin/';
		const redirectTo = 'http://jetpack.com/';
		const url = getThankYouPageUrl( { ...defaultArgs, adminUrl, redirectTo } );
		expect( url ).toBe( redirectTo );
	} );

	it( 'redirects to external redirectTo url if the hostame is akismet.com', () => {
		const adminUrl = 'https://my.site/wp-admin/';
		const redirectTo = 'http://akismet.com/';
		const url = getThankYouPageUrl( { ...defaultArgs, adminUrl, redirectTo } );
		expect( url ).toBe( redirectTo );
	} );

	it( 'redirects to external redirectTo url if the hostame is difmrequest.com', () => {
		const adminUrl = 'https://my.site/wp-admin/';
		const redirectTo = 'https://difmrequest.com/request-a-build-black-friday/';
		const url = getThankYouPageUrl( { ...defaultArgs, adminUrl, redirectTo } );
		expect( url ).toBe( redirectTo );
	} );

	it( 'redirects to manage purchase page if there is a renewal', () => {
		const cart = {
			...getMockCart(),
			products: [
				{
					...getEmptyResponseCartProduct(),
					subscription_id: '123abc',
					extra: { purchaseType: 'renewal' },
				},
			],
		};
		const url = getThankYouPageUrl( { ...defaultArgs, siteSlug: 'foo.bar', cart } );
		expect( url ).toBe( '/me/purchases/foo.bar/123abc' );
	} );

	it( 'does not redirect to url from cookie if cart contains a Google Apps product without a domain receipt', () => {
		const getUrlFromCookie = vi.fn( () => '/cookie' );
		const cart = {
			...getMockCart(),
			products: [
				{
					...getEmptyResponseCartProduct(),
					product_slug: 'wp_google_workspace_business_starter_monthly',
				},
			],
		};
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			cart,
			getUrlFromCookie,
		} );
		expect( url ).toBe( '/checkout/thank-you/foo.bar/:receiptId' );
	} );

	it( 'does redirect to url from cookie if cart contains a Google Apps product with a domain receipt', () => {
		const getUrlFromCookie = vi.fn( () => '/cookie' );
		const cart = {
			...getMockCart(),
			products: [
				{
					...getEmptyResponseCartProduct(),
					product_slug: 'wp_google_workspace_business_starter_monthly',
					extra: {
						receipt_for_domain: 1234,
					},
				},
			],
		};
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			cart,
			getUrlFromCookie,
		} );
		expect( url ).toBe( '/cookie?notice=purchase-success' );
	} );

	it( 'Redirects to root if there is no purchase and cart contains a Google Apps product without a domain receipt', () => {
		const getUrlFromCookie = vi.fn( () => '/cookie' );
		const cart = {
			...getMockCart(),
			products: [
				{
					...getEmptyResponseCartProduct(),
					product_slug: 'wp_google_workspace_business_starter_monthly',
				},
			],
		};
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			receiptId: undefined,
			noPurchaseMade: true,
			cart,
			getUrlFromCookie,
		} );
		expect( url ).toBe( '/' );
	} );

	it( 'redirects to afterPurchaseUrl if set even if there is a url from a cookie', () => {
		const getUrlFromCookie = vi.fn( () => '/cookie' );
		const cart = {
			...getMockCart(),
			products: [
				{
					...getEmptyResponseCartProduct(),
					product_slug: 'foo',
					extra: { afterPurchaseUrl: '/after/purchase/url' },
				},
			],
		};
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			cart,
			getUrlFromCookie,
		} );
		expect( url ).toBe( '/after/purchase/url' );
	} );

	it( 'redirects to url from cookie with notice type set to "purchase-success"', () => {
		const getUrlFromCookie = vi.fn( () => '/cookie' );
		const cart = {
			...getMockCart(),
			products: [
				{
					...getEmptyResponseCartProduct(),
					product_slug: 'foo',
				},
			],
		};
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			cart,
			getUrlFromCookie,
		} );
		expect( url ).toBe( '/cookie?notice=purchase-success' );
	} );

	it( 'Should store the current URL in the redirect cookie when called from the editor', () => {
		const saveUrlToCookie = vi.fn();
		const cart = {
			...getMockCart(),
			products: [],
		};
		window.history.replaceState( null, '', '/editor' );
		const url = window.location.href;
		getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			cart,
			isInModal: true,
			saveUrlToCookie,
		} );
		expect( saveUrlToCookie ).toHaveBeenCalledWith( url );
	} );

	it( 'Should store the thank you URL in the redirect cookie when called from the editor with an e-commerce plan', () => {
		const saveUrlToCookie = vi.fn();
		const cart = {
			...getMockCart(),
			products: [
				{
					...getEmptyResponseCartProduct(),
					product_slug: PLAN_ECOMMERCE,
				},
			],
		};
		getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			cart,
			isInModal: true,
			saveUrlToCookie,
		} );
		expect( saveUrlToCookie ).toHaveBeenCalledWith( '/checkout/thank-you/foo.bar/:receiptId' );
	} );

	it( 'redirects to url from cookie followed by purchase id if there is no site', () => {
		const getUrlFromCookie = vi.fn( () => '/cookie' );
		const cart = {
			...getMockCart(),
			cart_key: 'no-site' as CartKey,
			products: [
				{
					...getEmptyResponseCartProduct(),
					id: '123',
				},
			],
		};
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			cart,
			getUrlFromCookie,
			purchaseId: samplePurchaseId,
		} );
		expect( url ).toBe( `/cookie/${ samplePurchaseId }` );
	} );

	it( 'redirects to url from cookie followed by receipt id if there is no site', () => {
		const getUrlFromCookie = vi.fn( () => '/cookie' );
		const cart = {
			...getMockCart(),
			cart_key: 'no-site' as CartKey,
			products: [ { ...getEmptyResponseCartProduct(), id: '123' } ],
		};
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			cart,
			receiptId: samplePurchaseId,
			getUrlFromCookie,
		} );
		expect( url ).toBe( `/cookie/${ samplePurchaseId }` );
	} );

	it( 'redirects to url from cookie followed by receipt id if there is a site but wpcom_signup_complete_flow_name from session storage is equal to "domain"', () => {
		const getUrlFromCookie = vi.fn( () => '/cookie' );
		window.sessionStorage.setItem( 'wpcom_signup_complete_flow_name', 'domain' );
		const cart = {
			...getMockCart(),
			products: [
				{
					...getEmptyResponseCartProduct(),
					id: '123',
				},
			],
		};
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			cart,
			receiptId: samplePurchaseId,
			getUrlFromCookie,
		} );
		expect( url ).toBe( `/cookie/${ samplePurchaseId }` );
	} );

	it( 'redirects to url from cookie followed by receipt id placeholder if there is no site', () => {
		const getUrlFromCookie = vi.fn( () => '/cookie' );
		const cart = {
			...getMockCart(),
			cart_key: 'no-site' as CartKey,
			products: [
				{
					...getEmptyResponseCartProduct(),
					id: '123',
				},
			],
		};
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			cart,
			getUrlFromCookie,
		} );
		expect( url ).toBe( '/cookie/:receiptId' );
	} );

	it( 'redirects to url from cookie followed by placeholder receiptId if there is no site, and there is no receipt', () => {
		const getUrlFromCookie = vi.fn( () => '/cookie' );
		const cart = {
			...getMockCart(),
			cart_key: 'no-site' as CartKey,
			products: [
				{
					...getEmptyResponseCartProduct(),
					id: '123',
				},
			],
		};
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			cart,
			getUrlFromCookie,
		} );
		expect( url ).toBe( '/cookie/:receiptId' );
	} );

	it( 'redirects to url from cookie followed by receipt id and Gravatar domain parameter', () => {
		const getUrlFromCookie = vi.fn( () => '/cookie' );
		const cart = {
			...getMockCart(),
			cart_key: 'no-site' as CartKey,
			products: [
				{
					...getEmptyResponseCartProduct(),
					id: '123',
				},
			],
		};
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'no-site',
			cart,
			isGravatarDomain: true,
			receiptId: samplePurchaseId,
			getUrlFromCookie,
		} );
		expect( url ).toBe( `/cookie/${ samplePurchaseId }?isGravatarDomain=1` );
	} );

	it( 'redirects to thank-you page followed by placeholder receiptId if no cookie url is set, there is no site, and there is no receipt', () => {
		const cart = {
			...getMockCart(),
			cart_key: 'no-site' as CartKey,
			products: [
				{
					...getEmptyResponseCartProduct(),
					id: '123',
				},
			],
		};
		const url = getThankYouPageUrl( { ...defaultArgs, siteSlug: 'foo.bar', cart } );
		expect( url ).toBe( '/checkout/thank-you/foo.bar/:receiptId' );
	} );

	it( 'redirects to thank-you page followed by receipt id and Gravatar domain parameter if no cookie url is set', () => {
		const cart = {
			...getMockCart(),
			cart_key: 'no-site' as CartKey,
			products: [
				{
					...getEmptyResponseCartProduct(),
					id: '123',
				},
			],
		};
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'no-site',
			cart,
			isGravatarDomain: true,
			receiptId: samplePurchaseId,
		} );
		expect( url ).toBe( `/checkout/thank-you/no-site/${ samplePurchaseId }?isGravatarDomain=1` );
	} );

	it( 'redirects to thank-you page with dashboard query param if present', () => {
		vi.mocked( getDashboardFromQuery ).mockReturnValue( 'a4a' );
		const cart = {
			...getMockCart(),
			cart_key: 'no-site' as CartKey,
			products: [
				{
					...getEmptyResponseCartProduct(),
					id: '123',
				},
			],
		};
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'no-site',
			cart,
			receiptId: samplePurchaseId,
		} );
		expect( url ).toBe( `/checkout/thank-you/no-site/${ samplePurchaseId }?dashboard=a4a` );
	} );

	it( 'redirects to thank-you page followed by purchase id if no cookie url is set, there is no site, and there is no receipt', () => {
		const cart = {
			...getMockCart(),
			cart_key: 'no-site' as CartKey,
			products: [
				{
					...getEmptyResponseCartProduct(),
					id: '123',
				},
			],
		};
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			purchaseId: samplePurchaseId,
			cart,
		} );
		expect( url ).toBe( `/checkout/thank-you/foo.bar/${ samplePurchaseId }` );
	} );

	it( 'redirects to thank-you page for a new site with a domain and some failed purchases', () => {
		const cart = {
			...getMockCart(),
			products: [
				{
					...getEmptyResponseCartProduct(),
					product_slug: 'some_domain',
					is_domain_registration: true,
					extra: { context: 'signup' },
					meta: 'my.site',
				},
			],
		};
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			cart,
			receiptId: samplePurchaseId,
		} );
		expect( url ).toBe( `/checkout/thank-you/foo.bar/${ samplePurchaseId }` );
	} );

	it( 'redirects to thank-you page for a new site without a domain', () => {
		const cart = {
			...getMockCart(),
			products: [
				{
					...getEmptyResponseCartProduct(),
					product_slug: 'some_domain',
					is_domain_registration: false,
					extra: { context: 'signup' },
					meta: 'my.site',
				},
			],
		};
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			cart,
			receiptId: samplePurchaseId,
		} );
		expect( url ).toBe( `/checkout/thank-you/foo.bar/${ samplePurchaseId }` );
	} );

	it( 'redirects to thank-you page for a new site with a domain and no failed purchases but G Suite is not in the cart if user is in invalid country', () => {
		const cart = {
			...getMockCart(),
			products: [
				{
					...getEmptyResponseCartProduct(),
					product_slug: 'some_domain',
					is_domain_registration: true,
					extra: { context: 'signup' },
					meta: 'my.site',
				},
			],
		};
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			cart,
			receiptId: samplePurchaseId,
		} );
		expect( url ).toBe( `/checkout/thank-you/foo.bar/${ samplePurchaseId }` );
	} );

	it( 'redirects to the thank you page if jetpack is not in the cart, blogger is in the cart, and the previous route is not the nudge', () => {
		const cart = {
			...getMockCart(),
			products: [
				{
					...getEmptyResponseCartProduct(),
					product_slug: 'blogger-bundle',
				},
			],
		};
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			cart,
			receiptId: samplePurchaseId,
		} );
		expect( url ).toBe( `/checkout/thank-you/foo.bar/${ samplePurchaseId }` );
	} );

	it( 'redirects to the thank you page if jetpack is not in the cart, personal is in the cart, and the previous route is not the nudge', () => {
		const cart = {
			...getMockCart(),
			products: [
				{
					...getEmptyResponseCartProduct(),
					product_slug: 'personal-bundle',
				},
			],
		};
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			cart,
			receiptId: samplePurchaseId,
		} );
		expect( url ).toBe( `/checkout/thank-you/foo.bar/${ samplePurchaseId }` );
	} );

	it( 'redirects to a Jetpack cloud redirectTo', () => {
		const redirectTo =
			'http://cloud.jetpack.com/purchases/add-payment-method/fast-hummingbird.jurassic.ninja';
		const url = getThankYouPageUrl( {
			...defaultArgs,
			redirectTo,
		} );
		expect( url ).toBe( redirectTo );
	} );

	describe( 'Professional Email upsell', () => {
		// We have to type cast this because we're only specifying incomplete data.
		// This should probably be completed someday.
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		const domains: any[] = [
			{
				domain: 'domain-with-gsuite.com',
				current_user_can_add_email: true,
				google_apps_subscription: { status: 'active' },
			},
			{
				domain: 'domain-with-titan.com',
				current_user_can_add_email: true,
				titan_mail_subscription: { status: 'active' },
			},
			{
				domain: 'domain-eligible.com',
				current_user_can_add_email: true,
			},
			{
				domain: 'domain-eligible-primary.com',
				current_user_can_add_email: true,
				primary_domain: true,
			},
			{
				domain: 'domain-eligible-for-free-trial.com',
				current_user_can_add_email: true,
				titan_mail_subscription: { is_eligible_for_introductory_offer: true },
			},
			{
				domain: 'domain-expired.com',
				current_user_can_add_email: true,
				expired: true,
			},
			{
				domain: 'invalid.wpcomstaging.com',
				current_user_can_add_email: true,
				is_wpcom_staging_domain: true,
			},
		];

		it( 'Is displayed if site has eligible domain and Blogger plan is in the cart', () => {
			const cart = {
				...getMockCart(),
				products: [
					{
						...getEmptyResponseCartProduct(),
						product_slug: PLAN_BLOGGER,
					},
				],
			};

			const url = getThankYouPageUrl( {
				...defaultArgs,
				cart,
				domains,
				receiptId: samplePurchaseId,
				siteSlug: 'foo.bar',
			} );

			expect( url ).toBe(
				`/checkout/offer-professional-email/domain-eligible-for-free-trial.com/${ samplePurchaseId }/foo.bar`
			);
		} );

		it( 'Is displayed if site has eligible domain and Personal plan is in the cart', () => {
			const cart = {
				...getMockCart(),
				products: [
					{
						...getEmptyResponseCartProduct(),
						product_slug: PLAN_PERSONAL,
					},
				],
			};

			const url = getThankYouPageUrl( {
				...defaultArgs,
				cart,
				domains,
				receiptId: samplePurchaseId,
				siteSlug: 'foo.bar',
			} );

			expect( url ).toBe(
				`/checkout/offer-professional-email/domain-eligible-for-free-trial.com/${ samplePurchaseId }/foo.bar`
			);
		} );

		it( 'Is displayed if site has eligible domain and Business plan is in the cart', () => {
			const cart = {
				...getMockCart(),
				products: [
					{
						...getEmptyResponseCartProduct(),
						product_slug: PLAN_BUSINESS,
					},
				],
			};

			const url = getThankYouPageUrl( {
				...defaultArgs,
				cart,
				domains,
				receiptId: samplePurchaseId,
				siteSlug: 'foo.bar',
			} );

			expect( url ).toBe(
				`/checkout/offer-professional-email/domain-eligible-for-free-trial.com/${ samplePurchaseId }/foo.bar`
			);
		} );

		it( 'Is displayed if site has eligible domain and eCommerce plan is in the cart', () => {
			const cart = {
				...getMockCart(),
				products: [
					{
						...getEmptyResponseCartProduct(),
						product_slug: PLAN_ECOMMERCE,
					},
				],
			};

			const url = getThankYouPageUrl( {
				...defaultArgs,
				cart,
				domains,
				receiptId: samplePurchaseId,
				siteSlug: 'foo.bar',
			} );

			expect( url ).toBe(
				`/checkout/offer-professional-email/domain-eligible-for-free-trial.com/${ samplePurchaseId }/foo.bar`
			);
		} );

		it( 'Is displayed if site has domain registration and eligible plan in the cart', () => {
			const cart = {
				...getMockCart(),
				products: [
					{
						...getEmptyResponseCartProduct(),
						product_slug: PLAN_PERSONAL,
					},
					{
						...getEmptyResponseCartProduct(),
						meta: 'domain-from-cart.com',
						is_domain_registration: true,
					},
				],
			};

			const url = getThankYouPageUrl( {
				...defaultArgs,
				cart,
				domains,
				receiptId: samplePurchaseId,
				siteSlug: 'foo.bar',
			} );

			expect( url ).toBe(
				`/checkout/offer-professional-email/domain-from-cart.com/${ samplePurchaseId }/foo.bar`
			);
		} );

		it( 'Is displayed if user is buying a domain only registration', () => {
			const cart = {
				...getMockCart(),
				products: [
					{
						...getEmptyResponseCartProduct(),
						is_domain_registration: true,
						meta: 'foo.bar',
					},
				],
			};

			const url = getThankYouPageUrl( {
				...defaultArgs,
				siteSlug: 'no-site',
				cart,
				receiptId: samplePurchaseId,
			} );

			expect( url ).toBe( `/checkout/thank-you/no-site/${ samplePurchaseId }` );
		} );

		it( 'Is not displayed if cart is missing', () => {
			const url = getThankYouPageUrl( {
				...defaultArgs,
				domains,
				receiptId: samplePurchaseId,
				siteSlug: 'foo.bar',
			} );

			expect( url ).toBe( `/checkout/thank-you/foo.bar/${ samplePurchaseId }` );
		} );

		it( 'Is not displayed if Google Workspace is in the cart', () => {
			const cart = {
				...getMockCart(),
				products: [
					{
						...getEmptyResponseCartProduct(),
						product_slug: GOOGLE_WORKSPACE_BUSINESS_STARTER_YEARLY,
					},
				],
			};

			const url = getThankYouPageUrl( {
				...defaultArgs,
				cart,
				domains,
				receiptId: samplePurchaseId,
				siteSlug: 'foo.bar',
			} );

			expect( url ).toBe( `/checkout/thank-you/foo.bar/${ samplePurchaseId }` );
		} );

		it( 'Is not displayed if Professional Email is in the cart', () => {
			const cart = {
				...getMockCart(),
				products: [
					{
						...getEmptyResponseCartProduct(),
						product_slug: TITAN_MAIL_MONTHLY_SLUG,
					},
				],
			};

			const url = getThankYouPageUrl( {
				...defaultArgs,
				cart,
				domains,
				receiptId: samplePurchaseId,
				siteSlug: 'foo.bar',
			} );

			expect( url ).toBe( `/checkout/thank-you/foo.bar/${ samplePurchaseId }` );
		} );

		it( 'Is not displayed if nudges should be hidden and site has eligible domain and Personal plan is in the cart', () => {
			const cart = {
				...getMockCart(),
				products: [
					{
						...getEmptyResponseCartProduct(),
						product_slug: PLAN_PERSONAL,
					},
				],
			};

			const url = getThankYouPageUrl( {
				...defaultArgs,
				cart,
				domains,
				hideNudge: true,
				receiptId: samplePurchaseId,
				siteSlug: 'foo.bar',
			} );

			expect( url ).toBe( `/checkout/thank-you/foo.bar/${ samplePurchaseId }` );
		} );

		describe( 'domain choice', () => {
			const freeTrialDomain = ( domain: string, details: object = {} ) => ( {
				domain,
				current_user_can_add_email: true,
				primary_domain: false,
				registration_date: '2024-01-01T00:00:00+00:00',
				titan_mail_subscription: { is_eligible_for_introductory_offer: true },
				...details,
			} );

			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			const upsellUrlFor = ( siteDomains: any[] ) =>
				getThankYouPageUrl( {
					...defaultArgs,
					cart: {
						...getMockCart(),
						products: [ { ...getEmptyResponseCartProduct(), product_slug: PLAN_PERSONAL } ],
					},
					domains: siteDomains,
					receiptId: samplePurchaseId,
					siteSlug: 'foo.bar',
				} );
			const upsellUrlForDomain = ( domain: string ) =>
				`/checkout/offer-professional-email/${ domain }/${ samplePurchaseId }/foo.bar`;

			it( "offers the site's own domain first", () => {
				expect(
					upsellUrlFor( [
						freeTrialDomain( 'primary.com', { primary_domain: true } ),
						freeTrialDomain( 'foo.bar' ),
					] )
				).toBe( upsellUrlForDomain( 'foo.bar' ) );
			} );

			it( 'offers the primary domain before a more recent one', () => {
				expect(
					upsellUrlFor( [
						freeTrialDomain( 'newer.com', { registration_date: '2025-01-01T00:00:00+00:00' } ),
						freeTrialDomain( 'primary.com', { primary_domain: true } ),
					] )
				).toBe( upsellUrlForDomain( 'primary.com' ) );
			} );

			it( 'offers the most recently registered domain when none is primary', () => {
				expect(
					upsellUrlFor( [
						freeTrialDomain( 'older.com' ),
						freeTrialDomain( 'newer.com', { registration_date: '2025-01-01T00:00:00+00:00' } ),
					] )
				).toBe( upsellUrlForDomain( 'newer.com' ) );
			} );

			it.each( [
				[ 'is expired', { expired: true } ],
				[ 'is a staging domain', { is_wpcom_staging_domain: true } ],
				[ 'already has Google Workspace', { google_apps_subscription: { status: 'active' } } ],
				[
					'already has Professional Email',
					{
						titan_mail_subscription: {
							status: 'suspended',
							is_eligible_for_introductory_offer: true,
						},
					},
				],
				[ "the user can't add email to", { current_user_can_add_email: false } ],
			] )( 'skips a domain that %s', ( _case, details ) => {
				expect(
					upsellUrlFor( [ freeTrialDomain( 'foo.bar', details ), freeTrialDomain( 'other.com' ) ] )
				).toBe( upsellUrlForDomain( 'other.com' ) );
			} );

			it( 'counts Google Workspace with another provider as no email', () => {
				expect(
					upsellUrlFor( [
						freeTrialDomain( 'foo.bar', {
							google_apps_subscription: { status: 'other_provider' },
						} ),
					] )
				).toBe( upsellUrlForDomain( 'foo.bar' ) );
			} );
		} );
	} );

	it( 'redirects to thank-you page if jetpack is in the cart', () => {
		const cart = {
			...getMockCart(),
			products: [
				{
					...getEmptyResponseCartProduct(),
					product_slug: 'jetpack_premium',
				},
			],
		};
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			cart,
			receiptId: samplePurchaseId,
		} );
		expect( url ).toBe( `/checkout/thank-you/foo.bar/${ samplePurchaseId }` );
	} );

	it( 'redirects to thank you page if jetpack is not in the cart, personal is in the cart, but hideNudge is true', () => {
		const cart = {
			...getMockCart(),
			products: [
				{
					...getEmptyResponseCartProduct(),
					product_slug: 'personal-bundle',
				},
			],
		};
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			cart,
			receiptId: samplePurchaseId,
			hideNudge: true,
		} );
		expect( url ).toBe( `/checkout/thank-you/foo.bar/${ samplePurchaseId }` );
	} );

	it( 'redirects to a url on the same site we are checking out', () => {
		const redirectTo = 'https://foo.bar/some-path?with-args=yes';
		const url = getThankYouPageUrl( {
			...defaultArgs,
			redirectTo,
			siteSlug: 'foo.bar',
		} );
		expect( url ).toBe( redirectTo );
	} );

	it( 'redirects to a url on the same subdirectory site we are checking out', () => {
		const redirectTo = 'https://foo.bar/subdirectory/some-path?with-args=yes';
		const url = getThankYouPageUrl( {
			...defaultArgs,
			redirectTo,
			siteSlug: 'foo.bar::subdirectory',
		} );
		expect( url ).toBe( redirectTo );
	} );

	it( 'redirects to the jetpack checkout thank you when jetpack checkout arg is set', () => {
		const cart = {
			...getMockCart(),
			products: [
				{
					...getEmptyResponseCartProduct(),
					product_slug: 'jetpack_backup_daily',
				},
			],
		};
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			cart,
			sitelessCheckoutType: 'jetpack',
		} );
		expect( url ).toBe( '/checkout/jetpack/thank-you/foo.bar/jetpack_backup_daily' );
	} );

	it( 'redirects to the akismet checkout thank you when akismet siteless arg is set', () => {
		const cart = {
			...getMockCart(),
			products: [
				{
					...getEmptyResponseCartProduct(),
					product_slug: 'ak_plus_yearly_2',
				},
			],
		};
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			cart,
			sitelessCheckoutType: 'akismet',
		} );
		expect( url ).toBe( '/checkout/akismet/thank-you/ak_plus_yearly_2' );
	} );

	it( 'redirects to the purchase management page when is akismet siteless and the purchaseType is a renewal', () => {
		const cart = {
			...getEmptyResponseCart(),
			products: [
				{
					...getEmptyResponseCartProduct(),
					product_slug: 'ak_plus_yearly_2',
					subscription_id: '123abc',
					extra: { purchaseType: 'renewal' },
				},
			],
		};
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			cart,
			sitelessCheckoutType: 'akismet',
		} );
		expect( url ).toBe( '/me/purchases/siteless.akismet.com/123abc' );
	} );

	it( 'redirects to the no-site thank you when the wpcom siteless arg is set', () => {
		const url = getThankYouPageUrl( {
			...defaultArgs,
			receiptId: 12342424241,
			sitelessCheckoutType: 'wpcom',
		} );
		expect( url ).toBe( '/checkout/thank-you/no-site/12342424241' );
	} );

	it( 'redirects to the no-site thank you with a receipt placeholder when the wpcom siteless arg is set and no receipt is known', () => {
		const url = getThankYouPageUrl( {
			...defaultArgs,
			sitelessCheckoutType: 'wpcom',
		} );
		expect( url ).toBe( '/checkout/thank-you/no-site/:receiptId' );
	} );

	it( 'redirects to the bare no-site thank you when the wpcom siteless receipt id is not an integer', () => {
		const url = getThankYouPageUrl( {
			...defaultArgs,
			receiptId: 'pending',
			sitelessCheckoutType: 'wpcom',
		} );
		expect( url ).toBe( '/checkout/thank-you/no-site' );
	} );

	it( 'ignores a disallowed external redirectTo and still uses the wpcom siteless thank you', () => {
		const url = getThankYouPageUrl( {
			...defaultArgs,
			receiptId: 12342424241,
			redirectTo: 'https://not-an-allowed-host.example.com/somewhere',
			sitelessCheckoutType: 'wpcom',
		} );
		expect( url ).toBe( '/checkout/thank-you/no-site/12342424241' );
	} );

	it( 'ignores a non-http redirectTo that names the site as its host', () => {
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			receiptId: 12342424241,
			redirectTo: 'javascript://foo.bar/%0Aalert(1)',
		} );
		expect( url ).not.toContain( 'javascript:' );
	} );

	it( 'ignores a non-http redirectTo that names an allowed host', () => {
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			receiptId: 12342424241,
			redirectTo: 'javascript://jetpack.com/%0Aalert(1)',
		} );
		expect( url ).not.toContain( 'javascript:' );
	} );

	it( 'returns a Studio redirectTo as is, keeping the receipt placeholder for the pending page', () => {
		const redirectTo = 'https://app.wordpress.studio/purchase-complete?receipt=:receiptId';
		const url = getThankYouPageUrl( {
			...defaultArgs,
			redirectTo,
			sitelessCheckoutType: 'studio',
		} );
		expect( url ).toBe( redirectTo );
	} );

	it( 'ignores a redirectTo on a host that only starts with a Studio host', () => {
		const url = getThankYouPageUrl( {
			...defaultArgs,
			receiptId: 12342424241,
			redirectTo: 'https://wordpress.studio.example.com/',
			sitelessCheckoutType: 'studio',
		} );
		expect( url ).toBe( '/checkout/thank-you/no-site/12342424241' );
	} );

	it( 'returns a redirectTo on the certification site as is', () => {
		const redirectTo = 'https://wordpresscertifications.com/exam/?status=paid&step=1';
		const url = getThankYouPageUrl( {
			...defaultArgs,
			redirectTo,
			sitelessCheckoutType: 'wpcom',
		} );
		expect( url ).toBe( redirectTo );
	} );

	it( 'ignores a redirectTo on a host that only starts with the certification site', () => {
		const url = getThankYouPageUrl( {
			...defaultArgs,
			receiptId: 12342424241,
			redirectTo: 'https://wordpresscertifications.com.example.com/',
			sitelessCheckoutType: 'wpcom',
		} );
		expect( url ).toBe( '/checkout/thank-you/no-site/12342424241' );
	} );

	describe( 'for a gift checkout', () => {
		it( 'redirects to the gift thank you page', () => {
			const url = getThankYouPageUrl( {
				...defaultArgs,
				receiptId: 12342424241,
				sitelessCheckoutType: 'wpcom-gift',
			} );
			expect( url ).toBe( '/checkout/thank-you/wpcom-gift/12342424241' );
		} );

		it( 'redirects to the gift thank you page with a placeholder receipt id when there is no receipt yet', () => {
			const url = getThankYouPageUrl( {
				...defaultArgs,
				sitelessCheckoutType: 'wpcom-gift',
			} );
			expect( url ).toBe( '/checkout/thank-you/wpcom-gift/:receiptId' );
		} );

		it( 'redirects to the redirectTo url when there is one', () => {
			const url = getThankYouPageUrl( {
				...defaultArgs,
				receiptId: 12342424241,
				redirectTo: '/home',
				sitelessCheckoutType: 'wpcom-gift',
			} );
			expect( url ).toBe( '/home' );
		} );
	} );

	it( 'redirects to the jetpack checkout thank you with `no_product` when jetpack checkout arg is set and the cart is empty', () => {
		const url = getThankYouPageUrl( {
			...defaultArgs,
			siteSlug: 'foo.bar',
			sitelessCheckoutType: 'jetpack',
		} );
		expect( url ).toBe( '/checkout/jetpack/thank-you/foo.bar/no_product' );
	} );

	describe( 'Plan Upgrade Upsell Nudge', () => {
		it( 'Does not offers discounted annual business plan upgrade when annual premium plan and DIFM light is purchased together.', () => {
			const cart = {
				...getMockCart(),
				products: [
					{
						...getEmptyResponseCartProduct(),
						product_slug: 'value_bundle',
						bill_period: '365',
					},
					{
						...getEmptyResponseCartProduct(),
						product_slug: WPCOM_DIFM_LITE,
					},
				],
			};
			const url = getThankYouPageUrl( {
				...defaultArgs,
				siteSlug: 'foo.bar',
				receiptId: samplePurchaseId,
				cart,
			} );
			expect( url ).toBe( `/checkout/thank-you/foo.bar/${ samplePurchaseId }` );
		} );

		it( 'Does not offers discounted annual business plan for tailored flows (https://wp.me/p58i-cBr).', () => {
			[ NEWSLETTER_FLOW ].forEach( ( flowName ) => {
				const getUrlFromCookie = vi.fn( () => '/cookie' );

				// set a tailored flow name
				sessionStorage.setItem( 'wpcom_signup_complete_flow_name', flowName );

				const cart = {
					...getMockCart(),
					products: [
						{
							...getEmptyResponseCartProduct(),
							product_slug: 'value_bundle',
							bill_period: '365',
						},
					],
				};
				const url = getThankYouPageUrl( {
					...defaultArgs,
					getUrlFromCookie,
					cart,
				} );

				expect( url ).toBe( '/cookie?notice=purchase-success' );

				// clean up the tailored flow name
				sessionStorage.removeItem( 'wpcom_signup_complete_flow_name' );
			} );
		} );
	} );

	// Siteless checkout flow
	describe( 'Jetpack Siteless Checkout Thank You', () => {
		it( 'redirects when jetpack checkout arg is set, but siteSlug is undefined.', () => {
			const cart = {
				...getMockCart(),
				products: [
					{
						...getEmptyResponseCartProduct(),
						product_slug: 'jetpack_backup_daily',
					},
				],
			};
			const url = getThankYouPageUrl( {
				...defaultArgs,
				siteSlug: undefined,
				cart,
				sitelessCheckoutType: 'jetpack',
			} );
			expect( url ).toBe(
				'/checkout/jetpack/thank-you/licensing-auto-activate/jetpack_backup_daily?receiptId=%3AreceiptId'
			);
		} );

		it( 'redirects with receiptId query param when a valid receipt ID is provided', () => {
			const cart = {
				...getMockCart(),
				products: [
					{
						...getEmptyResponseCartProduct(),
						product_slug: 'jetpack_backup_daily',
					},
				],
			};
			const url = getThankYouPageUrl( {
				...defaultArgs,
				siteSlug: undefined,
				cart,
				sitelessCheckoutType: 'jetpack',
				receiptId: 80023,
			} );
			expect( url ).toBe(
				'/checkout/jetpack/thank-you/licensing-auto-activate/jetpack_backup_daily?receiptId=80023'
			);
		} );

		it( 'redirects with receiptId query param when a valid receipt ID is provided as a string', () => {
			const cart = {
				...getMockCart(),
				products: [
					{
						...getEmptyResponseCartProduct(),
						product_slug: 'jetpack_backup_daily',
					},
				],
			};
			const url = getThankYouPageUrl( {
				...defaultArgs,
				siteSlug: undefined,
				cart,
				sitelessCheckoutType: 'jetpack',
				receiptId: '80023',
			} );
			expect( url ).toBe(
				'/checkout/jetpack/thank-you/licensing-auto-activate/jetpack_backup_daily?receiptId=80023'
			);
		} );

		it( 'redirects without receiptId query param when an invalid receipt ID is provided', () => {
			const cart = {
				...getMockCart(),
				products: [
					{
						...getEmptyResponseCartProduct(),
						product_slug: 'jetpack_backup_daily',
					},
				],
			};
			const url = getThankYouPageUrl( {
				...defaultArgs,
				siteSlug: undefined,
				cart,
				sitelessCheckoutType: 'jetpack',
				// We have to type cast this because we're specifying invalid data.
				// eslint-disable-next-line @typescript-eslint/no-explicit-any
				receiptId: 'invalid receipt ID' as any,
			} );
			expect( url ).toBe(
				'/checkout/jetpack/thank-you/licensing-auto-activate/jetpack_backup_daily'
			);
		} );

		// Jetpack siteless "Connect after checkout" flow.
		// Triggered when `connectAfterCheckout: true`, `adminUrl` is set, `fromSiteSlug` is set,
		// and `siteSlug` is falsy(undefined).
		it( "redirects to the site's wp-admin `connect_url_redirect` url to initiate Jetpack connection", () => {
			const adminUrl = 'https://my.site/wp-admin/';
			const fromSiteSlug = 'my.site';
			const productSlug = 'jetpack_backup_daily';

			const cart = {
				...getMockCart(),
				products: [
					{
						...getEmptyResponseCartProduct(),
						product_slug: productSlug,
					},
				],
			};
			const url = getThankYouPageUrl( {
				...defaultArgs,
				siteSlug: undefined,
				cart,
				sitelessCheckoutType: 'jetpack',
				connectAfterCheckout: true,
				adminUrl: adminUrl,
				fromSiteSlug: fromSiteSlug,
				receiptId: 'invalid receipt ID' as any,
			} );

			const redirectAfterAuth = `${ window.location.origin }/checkout/jetpack/thank-you/licensing-pending-async-activation/${ productSlug }?fromSiteSlug=${ fromSiteSlug }&productSlug=${ productSlug }`;

			expect( url ).toBe(
				addQueryArgs(
					{
						redirect_after_auth: redirectAfterAuth,
						from: 'connect-after-checkout',
					},
					`${ adminUrl }admin.php?page=jetpack&connect_url_redirect=true&jetpack_connect_login_redirect=true`
				)
			);
		} );

		it( "Connect-after-checkout flow redirects to the site's wp-admin `connect_url_redirect` url, along with a `redirect_to` query param when available", () => {
			const adminUrl = 'https://my.site/wp-admin/';
			const fromSiteSlug = 'my.site';
			const productSlug = 'jetpack_backup_daily';

			const cart = {
				...getMockCart(),
				products: [
					{
						...getEmptyResponseCartProduct(),
						product_slug: productSlug,
					},
				],
			};
			const url = getThankYouPageUrl( {
				...defaultArgs,
				siteSlug: undefined,
				cart,
				receiptId: 'invalid receipt ID' as any,
				sitelessCheckoutType: 'jetpack',
				connectAfterCheckout: true,
				adminUrl: adminUrl,
				fromSiteSlug: fromSiteSlug,
				redirectTo: 'https://foo.bar/some-path?with-args=yes',
			} );

			const redirectAfterAuth = `${ window.location.origin }/checkout/jetpack/thank-you/licensing-pending-async-activation/${ productSlug }?fromSiteSlug=${ fromSiteSlug }&productSlug=${ productSlug }&redirect_to=https%3A%2F%2Ffoo.bar%2Fsome-path%3Fwith-args%3Dyes`;

			expect( url ).toBe(
				addQueryArgs(
					{
						redirect_after_auth: redirectAfterAuth,
						from: 'connect-after-checkout',
					},
					`${ adminUrl }admin.php?page=jetpack&connect_url_redirect=true&jetpack_connect_login_redirect=true`
				)
			);
		} );

		it( 'Redirects to the 100 year plan thank-you page when the 100 year plan is available', () => {
			const cart = {
				...getMockCart(),
				products: [
					{
						...getEmptyResponseCartProduct(),
						product_slug: PLAN_100_YEARS,
					},
				],
			};
			const url = getThankYouPageUrl( {
				...defaultArgs,
				siteSlug: 'yourgroovydomain.com',
				receiptId: 999999,
				cart,
			} );
			expect( url ).toBe( '/checkout/100-year/thank-you/yourgroovydomain.com/999999' );
		} );

		it( 'Redirects to the 100 year thank-you page when a 100-year domain was purchased (volume 100)', () => {
			const cart = {
				...getMockCart(),
				products: [
					{
						...getEmptyResponseCartProduct(),
						product_slug: 'domain_reg',
						is_domain_registration: true,
						meta: 'example-100-year.com',
						volume: 100,
					},
				],
			};
			const url = getThankYouPageUrl( {
				...defaultArgs,
				siteSlug: 'yourgroovydomain.com',
				receiptId: 999999,
				cart,
			} );
			expect( url ).toBe( '/checkout/100-year/thank-you/yourgroovydomain.com/999999' );
		} );

		it( 'redirects with jetpackTemporarySiteId query param when available', () => {
			const cart = {
				...getMockCart(),
				products: [
					{
						...getEmptyResponseCartProduct(),
						product_slug: 'jetpack_backup_daily',
					},
				],
			};
			const url = getThankYouPageUrl( {
				...defaultArgs,
				siteSlug: undefined,
				cart,
				sitelessCheckoutType: 'jetpack',
				receiptId: 80023,
				jetpackTemporarySiteId: '123456789',
			} );
			expect( url ).toBe(
				'/checkout/jetpack/thank-you/licensing-auto-activate/jetpack_backup_daily?receiptId=80023&siteId=123456789'
			);
		} );

		it( 'Siteless checkout redirects with `redirect_to` query param when available', () => {
			const cart = {
				...getMockCart(),
				products: [
					{
						...getEmptyResponseCartProduct(),
						product_slug: 'jetpack_backup_daily',
					},
				],
			};
			const url = getThankYouPageUrl( {
				...defaultArgs,
				siteSlug: undefined,
				cart,
				sitelessCheckoutType: 'jetpack',
				receiptId: 80023,
				redirectTo: 'https://foo.bar/some-path?with-args=yes',
			} );
			expect( url ).toBe(
				'/checkout/jetpack/thank-you/licensing-auto-activate/jetpack_backup_daily?receiptId=80023&redirect_to=https%3A%2F%2Ffoo.bar%2Fsome-path%3Fwith-args%3Dyes'
			);
		} );

		it( '/checkout/gift/thank-you/:site when gift purchase', () => {
			const url = getThankYouPageUrl( {
				...defaultArgs,
				cart: {
					...getMockCart(),
					products: [
						{
							...getEmptyResponseCartProduct(),
							product_slug: PLAN_PERSONAL,
						},
					],
					is_gift_purchase: true,
					gift_details: { receiver_blog_slug: 'foo.bar', receiver_blog_id: 123 },
				},
			} );
			expect( url ).toBe( '/checkout/gift/thank-you/foo.bar' );
		} );

		it( '/marketplace/than-you/:productSlug/:site when purchasing marketplace products', () => {
			const url = getThankYouPageUrl( {
				...defaultArgs,
				cart: {
					...getMockCart(),
					products: [
						{
							...getEmptyResponseCartProduct(),
							extra: {
								is_marketplace_product: true,
								product_type: 'marketplace_plugin',
								product_slug: 'plugin-slug1',
							},
						},
						{
							...getEmptyResponseCartProduct(),
							extra: {
								is_marketplace_product: true,
								product_type: 'marketplace_plugin',
								product_slug: 'plugin-slug2',
							},
						},
						{
							...getEmptyResponseCartProduct(),
							extra: {
								is_marketplace_product: true,
								product_type: 'marketplace_theme',
								product_slug: 'theme-slug1',
							},
						},
						{
							...getEmptyResponseCartProduct(),
							extra: {
								is_marketplace_product: true,
								product_type: 'marketplace_theme',
								product_slug: 'theme-slug2',
							},
						},
					],
				},
				siteSlug: 'site.slug',
			} );
			expect( url ).toBe(
				'/marketplace/thank-you/site.slug?plugins=plugin-slug1%2Cplugin-slug2&themes=theme-slug1%2Ctheme-slug2'
			); // %2C is a comma
		} );

		it( 'Error when gift purchase missing blog_slug', () => {
			expect( () =>
				getThankYouPageUrl( {
					...defaultArgs,
					cart: {
						...getMockCart(),
						products: [
							{
								...getEmptyResponseCartProduct(),
								product_slug: PLAN_PERSONAL,
							},
						],
						is_gift_purchase: true,
						gift_details: { receiver_blog_id: 123 },
					},
				} )
			).toThrow();
		} );
	} );

	describe( 'Congrats removals', () => {
		it( 'redirects to /email/:domain/manage/:site when purchasing only Titan Mail', () => {
			const url = getThankYouPageUrl( {
				...defaultArgs,
				cart: {
					...getMockCart(),
					products: [
						{
							...getEmptyResponseCartProduct(),
							product_slug: TITAN_MAIL_MONTHLY_SLUG,
							meta: 'example.com', // meta holds the domain - not the same thing as siteSlug
							extra: {
								email_users: [ { email: 'test@example.com' } ],
							},
						},
					],
				},
				siteSlug: 'foo.bar',
			} );
			expect( url ).toBe(
				`/email/example.com/manage/foo.bar?new-email=${ encodeURIComponent( 'test@example.com' ) }`
			);
		} );

		it( 'redirects to /checkout/thank-you when purchasing multiple products including titanmail', () => {
			const url = getThankYouPageUrl( {
				...defaultArgs,
				cart: {
					...getMockCart(),
					products: [
						{
							...getEmptyResponseCartProduct(),
							product_slug: 'personal-bundle',
						},
						{
							...getEmptyResponseCartProduct(),
							product_slug: TITAN_MAIL_MONTHLY_SLUG,
							extra: {
								email_users: [ { email: 'test@example.com' } ],
							},
						},
					],
				},
				siteSlug: 'foo.bar',
				receiptId: samplePurchaseId,
			} );
			expect( url ).toBe(
				`/checkout/thank-you/foo.bar/${ samplePurchaseId }?email=${ encodeURIComponent(
					'test@example.com'
				) }`
			);
		} );
	} );

	describe( 'A4A client checkout', () => {
		it( 'should return the redirectTo URL when provided for A4A client checkout', () => {
			const result = getThankYouPageUrl( {
				sitelessCheckoutType: 'a4a',
				redirectTo: '/custom/redirect/path',
			} );
			expect( result ).toBe( '/custom/redirect/path' );
		} );

		it( 'should return the default client subscriptions page for A4A client checkout without redirectTo', () => {
			const result = getThankYouPageUrl( {
				sitelessCheckoutType: 'a4a',
			} );
			expect( result ).toBe( '/client/subscriptions' );
		} );
	} );

	describe( 'Unified siteless checkout', () => {
		it( 'should redirect to the cookie URL with siteId when cookie contains post-checkout-onboarding path', () => {
			const getUrlFromCookie = vi.fn(
				() => '/setup/onboarding-unified/post-checkout-onboarding/step'
			);
			const siteId = 12345;

			const url = getThankYouPageUrl( {
				...defaultArgs,
				sitelessCheckoutType: 'unified',
				siteId,
				getUrlFromCookie,
			} );

			expect( url ).toBe( '/setup/onboarding-unified/post-checkout-onboarding/step?siteId=12345' );
		} );

		it( 'should append siteId to existing query parameters when cookie URL already has them', () => {
			const getUrlFromCookie = vi.fn(
				() => '/setup/onboarding-unified/post-checkout-onboarding?existing=param'
			);
			const siteId = 67890;

			const url = getThankYouPageUrl( {
				...defaultArgs,
				sitelessCheckoutType: 'unified',
				siteId,
				getUrlFromCookie,
			} );

			expect( url ).toBe(
				'/setup/onboarding-unified/post-checkout-onboarding?existing=param&siteId=67890'
			);
		} );

		it( 'should return /?checkout_type=unified fallback when cookie URL does not contain post-checkout-onboarding path even if siteSlug is provided', () => {
			const getUrlFromCookie = vi.fn( () => '/some/other/path' );
			const siteId = 12345;

			const url = getThankYouPageUrl( {
				...defaultArgs,
				sitelessCheckoutType: 'unified',
				siteId,
				siteSlug: 'foo.bar',
				getUrlFromCookie,
			} );

			expect( url ).toBe( '/?checkout_type=unified' );
		} );

		it( 'should return /?checkout_type=unified fallback when no cookie URL is available even if siteSlug is provided', () => {
			const getUrlFromCookie = vi.fn( () => undefined );
			const siteId = 12345;

			const url = getThankYouPageUrl( {
				...defaultArgs,
				sitelessCheckoutType: 'unified',
				siteId,
				siteSlug: 'foo.bar',
				getUrlFromCookie,
			} );

			expect( url ).toBe( '/?checkout_type=unified' );
		} );

		it( 'should return /?checkout_type=unified fallback when cookie URL is empty string even if siteSlug is provided', () => {
			const getUrlFromCookie = vi.fn( () => '' );
			const siteId = 12345;

			const url = getThankYouPageUrl( {
				...defaultArgs,
				sitelessCheckoutType: 'unified',
				siteId,
				siteSlug: 'foo.bar',
				getUrlFromCookie,
			} );

			expect( url ).toBe( '/?checkout_type=unified' );
		} );

		it( 'should redirect to checkout thank you page when cart has ecommerce plan', () => {
			const getUrlFromCookie = vi.fn( () => '/setup/onboarding-unified/post-checkout-onboarding' );
			const siteId = 12345;
			const receiptId = 67890;
			const cart = {
				...getMockCart(),
				products: [
					{
						...getEmptyResponseCartProduct(),
						product_slug: PLAN_ECOMMERCE,
					},
				],
			};

			const url = getThankYouPageUrl( {
				...defaultArgs,
				sitelessCheckoutType: 'unified',
				siteId,
				receiptId,
				cart,
				getUrlFromCookie,
			} );

			expect( url ).toBe( '/checkout/thank-you/12345/67890' );
		} );

		it( 'should follow normal cookie logic when cart has non-ecommerce plan', () => {
			const getUrlFromCookie = vi.fn( () => '/setup/onboarding-unified/post-checkout-onboarding' );
			const siteId = 12345;
			const cart = {
				...getMockCart(),
				products: [
					{
						...getEmptyResponseCartProduct(),
						product_slug: PLAN_BUSINESS,
					},
				],
			};

			const url = getThankYouPageUrl( {
				...defaultArgs,
				sitelessCheckoutType: 'unified',
				siteId,
				cart,
				getUrlFromCookie,
			} );

			expect( url ).toBe( '/setup/onboarding-unified/post-checkout-onboarding?siteId=12345' );
		} );

		it( 'should append :siteId placeholder when cookie URL contains post-checkout-onboarding path but siteId is undefined', () => {
			const getUrlFromCookie = vi.fn( () => '/setup/onboarding-unified/post-checkout-onboarding' );

			const url = getThankYouPageUrl( {
				...defaultArgs,
				sitelessCheckoutType: 'unified',
				siteId: undefined,
				getUrlFromCookie,
			} );

			expect( url ).toBe( '/setup/onboarding-unified/post-checkout-onboarding?siteId=:siteId' );
		} );

		it( 'should append :siteId placeholder after existing query params when siteId is undefined', () => {
			const getUrlFromCookie = vi.fn(
				() => '/setup/onboarding-unified/post-checkout-onboarding?existing=param'
			);

			const url = getThankYouPageUrl( {
				...defaultArgs,
				sitelessCheckoutType: 'unified',
				siteId: undefined,
				getUrlFromCookie,
			} );

			expect( url ).toBe(
				'/setup/onboarding-unified/post-checkout-onboarding?existing=param&siteId=:siteId'
			);
		} );

		it( 'should use :siteId placeholder in ecommerce thank-you URL when siteId is undefined', () => {
			const getUrlFromCookie = vi.fn( () => '/setup/onboarding-unified/post-checkout-onboarding' );
			const receiptId = 67890;
			const cart = {
				...getMockCart(),
				products: [
					{
						...getEmptyResponseCartProduct(),
						product_slug: PLAN_ECOMMERCE,
					},
				],
			};

			const url = getThankYouPageUrl( {
				...defaultArgs,
				sitelessCheckoutType: 'unified',
				siteId: undefined,
				receiptId,
				cart,
				getUrlFromCookie,
			} );

			expect( url ).toBe( '/checkout/thank-you/:siteId/67890' );
		} );
	} );
} );

describe( 'getAllowedExternalRedirectHosts', () => {
	const mockedConfig = config as unknown as Mock;
	let actualConfig: typeof config;

	beforeAll( async () => {
		( { default: actualConfig } = await vi.importActual<
			typeof import( '@automattic/calypso-config' )
		>( '@automattic/calypso-config' ) );
	} );

	afterEach( () => {
		mockedConfig.mockImplementation( ( key ) => actualConfig( key ) );
	} );

	function mockConfig( extras ) {
		mockedConfig.mockImplementation( ( key ) => {
			if ( key === 'checkout_additional_allowed_redirect_hosts' ) {
				return extras;
			}
			return actualConfig( key );
		} );
	}

	it( 'returns the base allowlist when no extras are configured', () => {
		mockConfig( undefined );
		const hosts = getAllowedExternalRedirectHosts();
		expect( hosts ).toContain( 'my.wordpress.com' );
		expect( hosts ).toContain( 'jetpack.com' );
	} );

	it( 'includes the Studio return hosts in every environment', () => {
		mockConfig( undefined );
		const hosts = getAllowedExternalRedirectHosts();
		expect( hosts ).toContain( 'wordpress.studio' );
		expect( hosts ).toContain( 'app.wordpress.studio' );
	} );

	it( 'appends entries from checkout_additional_allowed_redirect_hosts', () => {
		mockConfig( [ 'telex.example.test', 'telex-staging.example.test' ] );
		const hosts = getAllowedExternalRedirectHosts();
		expect( hosts ).toContain( 'my.wordpress.com' );
		expect( hosts ).toContain( 'telex.example.test' );
		expect( hosts ).toContain( 'telex-staging.example.test' );
	} );

	it( 'ignores a non-array extras value defensively', () => {
		mockConfig( 'not-an-array' );
		const hosts = getAllowedExternalRedirectHosts();
		expect( hosts ).toContain( 'my.wordpress.com' );
		expect( hosts ).not.toContain( 'not-an-array' );
	} );
} );
