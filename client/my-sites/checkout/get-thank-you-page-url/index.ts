/**
 * This logic is complex and in many cases quite old. To keep it functional and
 * comprehensible and to prevent regressions, all possible outputs are covered
 * by unit tests in
 * `client/my-sites/checkout/get-thank-you-page-url/test/get-thank-you-page-url.ts`.
 *
 * IF YOU CHANGE THIS FUNCTION ALSO CHANGE THE TESTS!
 */
import config from '@automattic/calypso-config';
import {
	JETPACK_PRODUCTS_LIST,
	JETPACK_RESET_PLANS,
	JETPACK_REDIRECT_URL,
	redirectCheckoutToWpAdmin,
	isTitanMail,
	is100Year,
	isValidFeatureKey,
} from '@automattic/calypso-products';
import {
	URL_TYPE,
	determineUrlType,
	format as formatUrl,
	getUrlParts,
	getUrlFromParts,
} from '@automattic/calypso-url';
import { isTailoredSignupFlow } from '@automattic/onboarding';
import debugFactory from 'debug';
import { getDashboardFromQuery } from 'calypso/dashboard/app/routing';
import { REMOTE_PATH_AUTH } from 'calypso/jetpack-connect/constants';
import {
	getGoogleApps,
	hasGoogleApps,
	hasRenewalItem,
	getDomainRegistrations,
	getRenewalItems,
	hasBloggerPlan,
	hasPersonalPlan,
	hasPremiumPlan,
	hasBusinessPlan,
	hasEcommercePlan,
	hasTitanMail,
	hasProPlan,
	hasStarterPlan,
	has100YearDomain,
} from 'calypso/lib/cart-values/cart-items';
import isJetpackCloud from 'calypso/lib/jetpack/is-jetpack-cloud';
import { STUDIO_WEB_HOSTS } from 'calypso/lib/studio/checkout-urls';
import { addQueryArgs, isExternal, resemblesUrl } from 'calypso/lib/url';
import { managePurchase } from 'calypso/me/purchases/paths';
import {
	getEmailManagementPath,
	getProfessionalEmailCheckoutUpsellPath,
} from 'calypso/my-sites/email/paths';
import {
	clearSignupCompleteFlowName,
	getSignupCompleteFlowName,
	persistSignupDestination,
	retrieveSignupDestination,
} from 'calypso/signup/storageUtils';
import { PURCHASE_SUCCESS_NOTICE_QUERY_VALUE } from '../checkout-thank-you/purchase-notice-constants';
import { CERTIFICATION_SITE_HOSTS } from '../src/lib/certification-site-urls';
import { isWpcomSitelessCheckoutType } from '../src/lib/is-wpcom-siteless-checkout-type';
import type { Domain } from '@automattic/api-core';
import type { ResponseCart, ResponseCartProduct } from '@automattic/shopping-cart';
import type { SitelessCheckoutType } from '@automattic/wpcom-checkout';

const debug = debugFactory( 'calypso:composite-checkout:get-thank-you-page-url' );

type SaveUrlToCookie = ( url: string ) => void;
type GetUrlFromCookie = () => string | undefined;

type PurchaseId = number;
type ReceiptId = number;
type ReceiptIdPlaceholder = ':receiptId';
type ReceiptIdOrPlaceholder = ReceiptIdPlaceholder | PurchaseId | ReceiptId;

const allowedExternalSites = [
	'my.wordpress.com',
	'my.localhost',
	'my.woo.ai',
	'my.woo.localhost',
	'my.a4a.localhost',
	'cloud.jetpack.com',
	'jetpack.cloud.localhost',
	'jetpack.com',
	'akismet.com',
	'gravatar.com',
	'difmrequest.com',
	...STUDIO_WEB_HOSTS,
	...CERTIFICATION_SITE_HOSTS,
];

/**
 * Returns the full set of external hostnames that checkout may redirect to.
 *
 * The base list lives in `allowedExternalSites` (cross-environment defaults).
 * The `checkout_additional_allowed_redirect_hosts` config key supplies
 * per-environment additions (e.g., partner hostnames in production,
 * `*.localhost` entries in development).
 *
 * Any value added here is trusted by the redirect logic — treat changes
 * with the same care as changes to `allowedExternalSites`.
 */
export function getAllowedExternalRedirectHosts(): readonly string[] {
	const extras = config< unknown >( 'checkout_additional_allowed_redirect_hosts' );
	const safeExtras = Array.isArray( extras ) ? ( extras as string[] ) : [];
	return [ ...allowedExternalSites, ...safeExtras ];
}

export interface PostCheckoutUrlArguments {
	siteSlug?: string;
	siteId?: number;
	adminUrl?: string;
	redirectTo?: string;
	receiptId?: number | string;
	noPurchaseMade?: boolean;
	purchaseId?: number | string;
	feature?: string;
	cart?: ResponseCart;
	isJetpackNotAtomic?: boolean;
	isGravatarDomain?: boolean;
	productAliasFromUrl?: string;
	getUrlFromCookie?: GetUrlFromCookie;
	saveUrlToCookie?: SaveUrlToCookie;
	hideNudge?: boolean;
	isInModal?: boolean;
	sitelessCheckoutType?: SitelessCheckoutType;
	jetpackTemporarySiteId?: string;
	adminPageRedirect?: string;
	domains?: Domain[];
	connectAfterCheckout?: boolean;
	/**
	 * `fromSiteSlug` is the Jetpack site slug passed from the site via url query arg (into
	 * checkout), for use cases when the site slug cannot be retrieved from state, ie- when there
	 * is not a site in context, such as in siteless checkout. As opposed to `siteSlug` which is
	 * the site slug present when the site is in context (ie- when site is connected and user is
	 * logged in).
	 */
	fromSiteSlug?: string;
}

/**
 * Determine where to send the user after checkout is complete.
 *
 * This logic is complex and in many cases quite old. To keep it functional and
 * comprehensible and to prevent regressions, all possible outputs are covered
 * by unit tests in
 * `client/my-sites/checkout/get-thank-you-page-url/test/get-thank-you-page-url.ts`.
 *
 * IF YOU CHANGE THIS FUNCTION ALSO CHANGE THE TESTS!
 *
 * IMPORTANT NOTE: this function must be called BEFORE checkout is complete
 * because redirect payment methods like PayPal send the user to the URL
 * returned by this function directly, so the URL must be generated and passed
 * to PayPal before the transaction begins.
 */
export default function getThankYouPageUrl( {
	siteSlug,
	siteId,
	adminUrl,
	redirectTo,
	receiptId,
	noPurchaseMade,
	purchaseId,
	feature,
	cart,
	sitelessCheckoutType,
	isJetpackNotAtomic,
	isGravatarDomain,
	productAliasFromUrl,
	getUrlFromCookie = retrieveSignupDestination,
	saveUrlToCookie = persistSignupDestination,
	hideNudge,
	isInModal,
	jetpackTemporarySiteId,
	adminPageRedirect,
	domains,
	connectAfterCheckout,
	fromSiteSlug,
}: PostCheckoutUrlArguments ): string {
	debug( 'starting getThankYouPageUrl' );

	// If we're given an explicit `redirectTo` query arg, make sure it's either internal
	// (i.e. on WordPress.com), the same site as the cart's site, a Jetpack cloud URL,
	// or a Jetpack or WP.com site's block editor (in wp-admin). This is required for Jetpack's
	// (and WP.com's) paid blocks Upgrade Nudge.
	// `javascript://<host>/%0A…` has the host of the site or of an allowed one, so only http(s)
	// and relative URLs are followed.
	const { protocol, hostname, port, pathname, searchParams } = getUrlParts( redirectTo ?? '' );
	if (
		redirectTo &&
		! connectAfterCheckout &&
		( ! protocol || protocol === 'http:' || protocol === 'https:' )
	) {
		if ( resemblesUrl( redirectTo ) && isRedirectSameSite( redirectTo, siteSlug ) ) {
			debug( 'has same site redirectTo, so returning that', redirectTo );
			return redirectTo;
		}
		if ( ! isExternal( redirectTo ) ) {
			debug( 'has a redirectTo that is not external, so returning that', redirectTo );
			return redirectTo;
		}

		const postId = searchParams.get( 'post' );
		// We cannot simply compare `hostname` to `siteSlug`, since the latter
		// might contain a path in the case of Jetpack subdirectory installs.
		if ( adminUrl && postId && redirectTo.startsWith( `${ adminUrl }post.php?` ) ) {
			const sanitizedRedirectTo = getUrlFromParts( {
				protocol: protocol,
				hostname: hostname,
				port: port,
				pathname: pathname,
				searchParams: new URLSearchParams( {
					post: postId,
					action: 'edit',
					plan_upgraded: '1',
				} ),
			} ).href;
			debug( 'returning sanitized internal redirectTo', sanitizedRedirectTo );
			return sanitizedRedirectTo;
		}

		if ( getAllowedExternalRedirectHosts().includes( hostname ) ) {
			debug( 'returning Jetpack.com, Jetpack Cloud, or Akismet redirectTo', redirectTo );
			return redirectTo;
		}

		debug( 'ignorning redirectTo', redirectTo );
	}

	// If there's a redirect URL set on a product in the cart, use the most recent one.
	const urlFromCart = cart ? getRedirectUrlFromCart( cart ) : null;
	if ( urlFromCart ) {
		debug( 'returning url from cart', urlFromCart );
		return urlFromCart;
	}

	// Note: this function is called early on for redirect payment methods like
	// Bancontact, when the receipt isn't set yet.
	//
	// For redirect payment methods like Bancontact, the `return_url` submitted
	// to the payment partner (Stripe) actually redirects to a pseudo-endpoint
	// (`/me/transactions/source-payment`) on `public-api.wordpress.com`.
	//
	// That pseudo-endpoint performs various duties and then uses a 302 redirect
	// to send the browser to the `success_url` originally sent by checkout to
	// start the transaction (to the `/me/transactions` endpoint). That URL
	// sometimes is for the calypso "pending" page
	// (`/checkout/thank-you/:site/pending/:orderId`) which requires an order ID
	// and its own `redirectTo` query param.
	//
	// The pseudo-endpoint modifies the `success_url` to add that order ID and to
	// replace the `:receiptId` placeholder with the actual receipt ID for the
	// transaction. The pending page (the `CheckoutPending` component in calypso)
	// then redirects the browser to the receipt page.
	//
	// If the receipt does not yet exist, then the pending page polls the orders
	// endpoint (`/me/transactions/order/:orderId`) for the transaction data,
	// then replaces the `:receiptId` placeholder itself and redirects to the
	// receipt page.
	const receiptIdOrPlaceholder = getReceiptIdOrPlaceholder( receiptId, purchaseId );
	debug( 'receiptIdOrPlaceholder is', receiptIdOrPlaceholder );

	// Check to see if the cart is a renewal and get the first renewal item
	const firstRenewalInCart =
		cart && hasRenewalItem( cart ) ? getRenewalItems( cart )[ 0 ] : undefined;

	// Jetpack userless & siteless checkout uses a special thank you page
	if ( sitelessCheckoutType === 'jetpack' ) {
		// extract a product from the cart, in userless/siteless checkout there should only be one
		const productSlug = cart?.products[ 0 ]?.product_slug ?? 'no_product';

		if ( siteSlug ) {
			debug( 'redirecting to userless jetpack thank you' );
			return `/checkout/jetpack/thank-you/${ siteSlug }/${ productSlug }`;
		}

		// siteless checkout - "Connect After Checkout" flow.
		if ( connectAfterCheckout && adminUrl && fromSiteSlug ) {
			debug( 'Redirecting to the site to initiate Jetpack connection' );
			// Remove "/wp-admin/" from the beginning of the REMOTE_PATH_AUTH because it's already
			// part of the `adminUrl` that we prepend to this path (below).
			const jetpackSiteAuthPath = REMOTE_PATH_AUTH.replace( /^\/wp-admin\//, '' );

			const calypsoHost =
				typeof window !== 'undefined'
					? window.location.protocol + '//' + window.location.host
					: 'https://wordpress.com';

			// Then After connection authorization, we'll redirect to the product license activation page.
			const redirectAfterAuthUrl = addQueryArgs(
				{
					receiptId: receiptIdOrPlaceholder,
					siteId: jetpackTemporarySiteId && parseInt( jetpackTemporarySiteId ),
					fromSiteSlug,
					productSlug,
					redirect_to: redirectTo,
				},
				`${ calypsoHost }/checkout/jetpack/thank-you/licensing-pending-async-activation/${ productSlug }`
			);

			const remoteSiteConnectUrl = addQueryArgs(
				{
					redirect_after_auth: redirectAfterAuthUrl,
					from: 'connect-after-checkout',
					...( config( 'env_id' ) === 'development' && { calypso_env: 'development' } ),
				},
				`${ adminUrl }${ jetpackSiteAuthPath }`
			);

			return remoteSiteConnectUrl;
		}

		// siteless checkout
		debug( 'redirecting to siteless jetpack thank you' );
		const thankYouUrl = `/checkout/jetpack/thank-you/licensing-auto-activate/${ productSlug }`;

		return addQueryArgs(
			{
				receiptId: receiptIdOrPlaceholder,
				siteId: jetpackTemporarySiteId && parseInt( jetpackTemporarySiteId ),
				redirect_to: redirectTo,
			},
			thankYouUrl
		);
	}

	// Asismet site-less checkout
	if ( sitelessCheckoutType === 'akismet' ) {
		// extract a product from the cart, in siteless checkout there should only be one
		const productSlug = cart?.products[ 0 ]?.product_slug ?? 'no_product';
		// This is a renewal, return to the individual product management page for this subscription
		if ( firstRenewalInCart ) {
			return managePurchase( 'siteless.akismet.com', firstRenewalInCart.subscription_id );
		}

		debug( 'redirecting to siteless Akismet thank you' );
		return `/checkout/akismet/thank-you/${ productSlug }`;
	}

	// A4A client checkout uses a custom thank you page
	if ( sitelessCheckoutType === 'a4a' ) {
		debug( 'redirecting to A4A client subscriptions page' );
		// If redirectTo is specified, use it. Otherwise, redirect to the client subscriptions page
		return redirectTo || '/client/subscriptions';
	}

	// Unified affiliate + paid media siteless checkout - handles post-checkout site creation flow
	if ( sitelessCheckoutType === 'unified' ) {
		// If there is an ecommerce plan in cart, redirect to checkout thank you page.
		// Use ':siteId' as a placeholder when siteId is not yet known (redirect payment methods
		// like PayPal generate this URL before the new site is created). The pending page will
		// replace ':siteId' with the actual blogId from the receipt.
		if ( cart && hasEcommercePlan( cart ) ) {
			debug( 'redirecting to Commerce thank you' );
			return `/checkout/thank-you/${ siteId ?? ':siteId' }/${ receiptIdOrPlaceholder }`;
		}

		// Get the post-checkout destination URL from cookie (set during onboarding-unified plans step)
		const urlFromCookie = getUrlFromCookie();

		if (
			urlFromCookie &&
			urlFromCookie.includes( '/setup/onboarding-unified/post-checkout-onboarding' )
		) {
			debug( 'redirecting to the saved post-checkout destination' );
			if ( siteId ) {
				return addQueryArgs( { siteId }, urlFromCookie );
			}
			// siteId is not yet known (redirect payment methods like PayPal generate this URL
			// before the new site is created). Append ':siteId' as a literal placeholder
			// rather than using addQueryArgs, which would percent-encode the colon and prevent
			// the pending page from detecting and replacing it.
			const separator = urlFromCookie.includes( '?' ) ? '&' : '?';
			return `${ urlFromCookie }${ separator }siteId=:siteId`;
		}

		// Fallback for unified checkout - let the pending page construct the URL
		// using the blogId from the receipt, and preserve the checkout_type param
		debug( 'unified checkout fallback, letting pending page construct URL' );
		return addQueryArgs( { checkout_type: 'unified' }, '/' );
	}

	if ( sitelessCheckoutType === 'wpcom-gift' && receiptIdOrPlaceholder ) {
		debug( 'redirecting to WordPress.com gift thank you' );
		return `/checkout/thank-you/wpcom-gift/${ receiptIdOrPlaceholder }`;
	}

	// WordPress.com siteless and gift checkout
	if (
		isWpcomSitelessCheckoutType( sitelessCheckoutType ) ||
		sitelessCheckoutType === 'wpcom-gift'
	) {
		debug( 'redirecting to siteless WordPress.com thank you' );
		return receiptIdOrPlaceholder
			? `/checkout/thank-you/no-site/${ receiptIdOrPlaceholder }`
			: '/checkout/thank-you/no-site';
	}

	// If there is no purchase, then send the user to a generic page (not
	// post-purchase related).
	if ( noPurchaseMade ) {
		debug( 'there was no purchase, so returning calypso root' );
		return '/';
	}

	// Gift purchases need to bypass everything below, especially the updateUrlInCookie
	// redirection to the ecommerce thank you page for ecommerce plan checkouts.
	if ( cart?.is_gift_purchase ) {
		debug( 'gift purchase cart.gift_details', cart?.gift_details );
		// Missing receiver_blog_slug should never happen but if it's missing we incorrectly
		// show a purchase thank you page for the users primary site instead.
		if ( ! cart?.gift_details?.receiver_blog_slug ) {
			throw new Error( 'Expected receiver_blog_slug in cart.gift_details, slug not found.' );
		}
		return `/checkout/gift/thank-you/${ cart?.gift_details?.receiver_blog_slug }`;
	}

	// Manual renewals usually have a `redirectTo` but if they do not, return to
	// the manage purchases page.
	if ( siteSlug && firstRenewalInCart?.subscription_id ) {
		const managePurchaseUrl = managePurchase( siteSlug, firstRenewalInCart.subscription_id );
		debug(
			'renewal item in cart',
			firstRenewalInCart,
			'so returning managePurchaseUrl',
			managePurchaseUrl
		);
		return managePurchaseUrl;
	}

	updateUrlInCookie( {
		adminPageRedirect,
		adminUrl,
		cart,
		feature,
		getUrlFromCookie,
		isInModal,
		isJetpackNotAtomic: Boolean( isJetpackNotAtomic ),
		productAliasFromUrl,
		receiptIdOrPlaceholder,
		redirectTo,
		saveUrlToCookie,
		siteSlug,
	} );

	// Fetch the thank-you page url from a cookie if it is set.
	const urlFromCookie = getUrlFromCookie();
	debug( 'cookie url is', urlFromCookie );

	// Use the cookie post-checkout URL followed by the receipt ID if this is a
	// signup flow that is not only for domain registrations and the cookie
	// post-checkout URL is not the signup "intent" flow.
	const signupFlowName = getSignupCompleteFlowName();

	if (
		( [ 'no-user', 'no-site' ].includes( String( cart?.cart_key ?? '' ) ) ||
			signupFlowName === 'domain' ) &&
		urlFromCookie &&
		receiptIdOrPlaceholder
	) {
		clearSignupCompleteFlowName();
		let newBlogReceiptUrl = `${ urlFromCookie }/${ receiptIdOrPlaceholder }`;
		debug( 'new blog created, so returning', newBlogReceiptUrl );

		if ( isGravatarDomain ) {
			newBlogReceiptUrl = addGravatarDomainQueryParam( newBlogReceiptUrl );
			debug( 'adding Gravatar domain query param to new blog receipt URL', newBlogReceiptUrl );
		}

		return newBlogReceiptUrl;
	}

	// disable upsell for given tailored signup users
	const isTailoredSignup = isTailoredSignupFlow( signupFlowName );

	const redirectUrlForPostCheckoutUpsell =
		! isTailoredSignup && receiptIdOrPlaceholder
			? getRedirectUrlForPostCheckoutUpsell( {
					receiptId: receiptIdOrPlaceholder,
					cart,
					siteSlug,
					hideUpsell: Boolean( hideNudge ),
					domains,
				} )
			: undefined;

	if ( redirectUrlForPostCheckoutUpsell ) {
		debug(
			'redirect for post-checkout upsell exists, so returning',
			redirectUrlForPostCheckoutUpsell
		);

		return redirectUrlForPostCheckoutUpsell;
	}

	// Display the cookie post-checkout URL (with the display mode query param
	// for special product-specific messaging and a notice param used by
	// in-editor checkout) if there is one set and the cart does not contain
	// Google Apps without a domain receipt.
	if ( cart && ! doesCartContainGoogleAppsWithoutDomainReceipt( cart ) && urlFromCookie ) {
		debug( 'is eligible for signup destination', urlFromCookie );
		const noticeType = getNoticeType( cart );
		return getUrlWithQueryParam( urlFromCookie, noticeType );
	}

	let fallbackUrl = getFallbackDestination( {
		receiptIdOrPlaceholder,
		siteSlug,
		adminUrl,
		feature,
		cart,
		isJetpackNotAtomic: Boolean( isJetpackNotAtomic ),
		productAliasFromUrl,
		adminPageRedirect,
		redirectTo,
	} );
	debug( 'returning fallback url', fallbackUrl );

	if ( isGravatarDomain ) {
		fallbackUrl = addGravatarDomainQueryParam( fallbackUrl );
		debug( 'adding Gravatar domain query param to fallback URL', fallbackUrl );
	}

	const queryParams: Record< string, string > = {};

	const dashboard = getDashboardFromQuery();

	if ( dashboard ) {
		queryParams.dashboard = dashboard;
		debug( 'adding dashboard query param to fallback URL', dashboard );
	}

	return getUrlWithQueryParam( fallbackUrl, queryParams );
}

function updateUrlInCookie( {
	adminPageRedirect,
	adminUrl,
	cart,
	feature,
	getUrlFromCookie,
	isInModal,
	isJetpackNotAtomic,
	productAliasFromUrl,
	receiptIdOrPlaceholder,
	redirectTo,
	saveUrlToCookie,
	siteSlug,
}: {
	adminPageRedirect?: string;
	adminUrl?: string;
	cart?: ResponseCart;
	feature?: string;
	getUrlFromCookie: GetUrlFromCookie;
	isInModal?: boolean;
	isJetpackNotAtomic?: boolean;
	productAliasFromUrl?: string;
	receiptIdOrPlaceholder: ReceiptIdOrPlaceholder | undefined;
	redirectTo?: string;
	saveUrlToCookie: SaveUrlToCookie;
	siteSlug?: string;
} ): void {
	// If there is an ecommerce plan in cart, then irrespective of the signup
	// flow destination (which tends to be set in a cookie), we will want the
	// final destination to always be "Thank You" page for the eCommerce plan.
	// This is because the ecommerce store setup happens in this page. If the
	// user purchases additional products via upsell nudges, the original saved
	// receipt ID will be used to display the Thank You page for the eCommerce
	// plan purchase.
	if ( cart && hasEcommercePlan( cart ) ) {
		const fallbackUrl = getFallbackDestination( {
			adminPageRedirect,
			adminUrl,
			cart,
			feature,
			isJetpackNotAtomic: Boolean( isJetpackNotAtomic ),
			productAliasFromUrl,
			receiptIdOrPlaceholder,
			redirectTo,
			siteSlug,
		} );

		saveUrlToCookie( fallbackUrl );
	}

	// If the user is making a purchase/upgrading within the editor, we want to
	// return them back to the editor after the purchase is successful.
	if ( isInModal && cart && ! hasEcommercePlan( cart ) ) {
		saveUrlToCookie( window?.location.href );
	}

	modifyCookieUrlIfAtomic( getUrlFromCookie, saveUrlToCookie, siteSlug );
}

function getReceiptIdOrPlaceholder(
	receiptId: string | number | undefined,
	purchaseId: string | number | undefined
): ReceiptIdOrPlaceholder | undefined {
	if ( receiptId && Number.isInteger( Number( receiptId ) ) ) {
		return Number( receiptId );
	}
	if ( receiptId && ! Number.isInteger( Number( receiptId ) ) ) {
		return undefined;
	}
	if ( purchaseId && Number.isInteger( Number( purchaseId ) ) ) {
		return Number( purchaseId );
	}
	if ( purchaseId && ! Number.isInteger( Number( purchaseId ) ) ) {
		return undefined;
	}
	return ':receiptId';
}

function getFallbackDestination( {
	receiptIdOrPlaceholder,
	siteSlug,
	adminUrl,
	feature,
	cart,
	isJetpackNotAtomic,
	productAliasFromUrl,
	adminPageRedirect,
	redirectTo,
}: {
	receiptIdOrPlaceholder: ReceiptIdOrPlaceholder | undefined;
	siteSlug: string | undefined;
	adminUrl: string | undefined;
	feature: string | undefined;
	cart: ResponseCart | undefined;
	isJetpackNotAtomic: boolean;
	productAliasFromUrl: string | undefined;
	adminPageRedirect?: string;
	redirectTo?: string;
} ): string {
	if ( ! siteSlug ) {
		debug( 'fallback is just root' );
		return '/';
	}

	// If we just purchased a Jetpack product or a Jetpack plan (either Jetpack Security or Jetpack Complete),
	// redirect to the my plans page. The product being purchased can come from the `product` prop or from the
	// cart so we need to check both places.
	const productsWithCustomThankYou = [ ...JETPACK_PRODUCTS_LIST, ...JETPACK_RESET_PLANS ];

	// Check the cart (since our Thank You modal doesn't support multiple products, we only take the first
	// one found).
	const productFromCart = cart?.products?.find( ( { product_slug } ) =>
		( productsWithCustomThankYou as ReadonlyArray< string > ).includes( product_slug )
	)?.product_slug;

	const purchasedProduct =
		productFromCart ||
		productsWithCustomThankYou.find(
			( productWithCustom ) => productWithCustom === productAliasFromUrl
		);
	if ( isJetpackNotAtomic && purchasedProduct ) {
		debug( 'the site is jetpack and bought a jetpack product', siteSlug, purchasedProduct );

		const adminPath = redirectTo || adminPageRedirect || 'admin.php?page=my-jetpack';

		// Jetpack Cloud will either redirect to wp-admin (if JETPACK_REDIRECT_CHECKOUT_TO_WPADMIN
		// flag is set), or otherwise will redirect to a Jetpack Redirect API url (source=jetpack-checkout-thankyou)
		if ( isJetpackCloud() ) {
			if ( redirectCheckoutToWpAdmin() && adminUrl ) {
				debug( 'checkout is Jetpack Cloud, returning wp-admin url' );
				return adminUrl + adminPath;
			}
			debug( 'checkout is Jetpack Cloud, returning Jetpack Redirect API url' );
			return `${ JETPACK_REDIRECT_URL }&site=${ siteSlug }&query=${ encodeURIComponent(
				`product=${ purchasedProduct }&thank-you=true`
			) }`;
		}
		// Otherwise if not Jetpack Cloud:
		return redirectCheckoutToWpAdmin() && adminUrl
			? adminUrl + adminPath
			: `/plans/my-plan/${ siteSlug }?thank-you=true&product=${ purchasedProduct }`;
	}

	// If we just purchased a legacy Jetpack plan, redirect to the Jetpack onboarding plugin install flow.
	if ( isJetpackNotAtomic ) {
		debug( 'the site is jetpack and has no jetpack product' );
		return `/plans/my-plan/${ siteSlug }?thank-you=true&install=all`;
	}

	if ( ! receiptIdOrPlaceholder ) {
		debug( 'product without receipt or placeholder' );
		return `/checkout/thank-you/${ siteSlug }`;
	}

	if ( feature && isValidFeatureKey( feature ) ) {
		debug( 'site with receipt or cart; feature is', feature );
		return `/checkout/thank-you/features/${ feature }/${ siteSlug }/${ receiptIdOrPlaceholder }`;
	}

	const is100YearPlanProduct = cart?.products?.some( is100Year );
	const is100YearDomainProduct = cart ? has100YearDomain( cart ) : false;
	if ( is100YearPlanProduct || is100YearDomainProduct ) {
		debug( 'site with 100 year plan' );
		return `/checkout/100-year/thank-you/${ siteSlug }/${ receiptIdOrPlaceholder }`;
	}

	const titanProducts = cart?.products?.filter( ( product ) => isTitanMail( product ) );
	if ( titanProducts && titanProducts.length > 0 ) {
		const emails = titanProducts[ 0 ].extra?.email_users;
		if ( emails && emails.length > 0 ) {
			debug( 'site with titan products' );
			if ( cart?.products?.length === 1 ) {
				const domain = titanProducts[ 0 ].meta;
				if ( domain ) {
					return getEmailManagementPath( siteSlug, domain, null, {
						'new-email': emails[ 0 ].email,
					} );
				}
			}
			return `/checkout/thank-you/${ siteSlug }/${ receiptIdOrPlaceholder }?email=${ emails[ 0 ].email }`;
		}
	}

	const marketplaceProducts =
		cart?.products?.filter( ( product ) => product?.extra?.is_marketplace_product ) || [];
	if ( marketplaceProducts.length > 0 ) {
		debug( 'site with marketplace products' );
		const marketplacePluginSlugs = marketplaceProducts
			.filter(
				( { extra } ) =>
					extra.product_type === 'marketplace_plugin' || extra.product_type === 'saas_plugin'
			)
			.map( ( { extra } ) => extra.product_slug );

		const marketplaceThemeSlugs = marketplaceProducts
			.filter( ( { extra } ) => extra.product_type === 'marketplace_theme' )
			.map( ( { extra } ) => extra.product_slug );
		return addQueryArgs(
			{
				...( marketplacePluginSlugs.length ? { plugins: marketplacePluginSlugs.join( ',' ) } : {} ),
				...( marketplaceThemeSlugs.length ? { themes: marketplaceThemeSlugs.join( ',' ) } : {} ),
			},
			`/marketplace/thank-you/${ siteSlug }`
		);
	}

	debug( 'simple thank-you page' );
	return `/checkout/thank-you/${ siteSlug }/${ receiptIdOrPlaceholder }`;
}

function getRedirectUrlForPostCheckoutUpsell( {
	receiptId,
	cart,
	siteSlug,
	hideUpsell,
	domains,
}: {
	receiptId: ReceiptId | ReceiptIdPlaceholder;
	cart: ResponseCart | undefined;
	siteSlug: string | undefined;
	hideUpsell: boolean;
	domains: Domain[] | undefined;
} ): string | undefined {
	if ( hideUpsell ) {
		return;
	}
	const professionalEmailUpsellUrl = getProfessionalEmailUpsellUrl( {
		receiptId,
		cart,
		siteSlug,
		domains,
	} );

	if ( professionalEmailUpsellUrl ) {
		return professionalEmailUpsellUrl;
	}
}

function getProfessionalEmailUpsellUrl( {
	receiptId,
	cart,
	siteSlug,
	domains,
}: {
	receiptId: ReceiptId | ReceiptIdPlaceholder;
	cart: ResponseCart | undefined;
	siteSlug: string | undefined;
	domains: Domain[] | undefined;
} ): string | undefined {
	if ( ! cart ) {
		return;
	}

	if ( hasGoogleApps( cart ) || hasTitanMail( cart ) ) {
		return;
	}

	if ( hasPremiumPlan( cart ) ) {
		return;
	}

	if (
		! hasBloggerPlan( cart ) &&
		! hasPersonalPlan( cart ) &&
		! hasBusinessPlan( cart ) &&
		! hasEcommercePlan( cart ) &&
		! hasProPlan( cart ) &&
		! hasStarterPlan( cart )
	) {
		return;
	}

	const domainRegistrations = getDomainRegistrations( cart );

	let domainName = null;

	// Uses either a domain being purchased, or the first domain eligible found in site domains
	if ( domainRegistrations.length > 0 ) {
		domainName = domainRegistrations[ 0 ].meta;
	} else if ( siteSlug && domains ) {
		domainName = getProfessionalEmailUpsellDomainName( siteSlug, domains );
	}

	if ( ! domainName ) {
		return;
	}

	return getProfessionalEmailCheckoutUpsellPath( siteSlug ?? domainName, domainName, receiptId );
}

/**
 * Returns the site's domain to offer a Professional Email free trial for: the
 * domain the site is at, if it's eligible, or else the primary domain, or else
 * the most recently registered one.
 */
function getProfessionalEmailUpsellDomainName( siteSlug: string, domains: Domain[] ) {
	const eligibleDomains = domains.filter(
		( domain ) =>
			! domain.expired &&
			! domain.is_wpcom_staging_domain &&
			! hasPaidEmail( domain ) &&
			domain.current_user_can_add_email &&
			domain.titan_mail_subscription?.is_eligible_for_introductory_offer
	);
	const siteDomain = eligibleDomains.find( ( domain ) => domain.domain === siteSlug );
	if ( siteDomain ) {
		return siteDomain.domain;
	}
	return eligibleDomains.sort(
		( a, b ) =>
			Number( b.primary_domain ) - Number( a.primary_domain ) ||
			new Date( b.registration_date ).valueOf() - new Date( a.registration_date ).valueOf()
	)[ 0 ]?.domain;
}

function hasPaidEmail( domain: Domain ) {
	const googleStatus = domain.google_apps_subscription?.status ?? 'no_subscription';
	const titanStatus = domain.titan_mail_subscription?.status;
	return (
		! [ 'no_subscription', 'other_provider' ].includes( googleStatus ) ||
		titanStatus === 'active' ||
		titanStatus === 'suspended'
	);
}

function getNoticeType(
	cart: ResponseCart | undefined
): undefined | { notice: typeof PURCHASE_SUCCESS_NOTICE_QUERY_VALUE } {
	if ( cart ) {
		return { notice: PURCHASE_SUCCESS_NOTICE_QUERY_VALUE };
	}
	return undefined;
}

function getUrlWithQueryParam( url = '/', queryParams: Record< string, string > = {} ): string {
	const urlType = determineUrlType( url );
	if ( urlType === URL_TYPE.INVALID || urlType === URL_TYPE.PATH_RELATIVE ) {
		return url;
	}
	const { search, origin, host, ...parsedURL } = getUrlParts( url );

	// getUrlFromParts can only handle absolute URLs, so add dummy data if needed.
	// formatUrl will remove it away, to match the previous url type.
	parsedURL.protocol = parsedURL.protocol || 'https:';
	parsedURL.hostname = parsedURL.hostname || '__domain__.invalid';

	const urlParts = {
		...parsedURL,
		searchParams: new URLSearchParams( {
			...Object.fromEntries( new URLSearchParams( search ) ),
			...queryParams,
		} ),
	};

	return formatUrl( getUrlFromParts( urlParts ), urlType );
}

function modifyUrlIfAtomic( siteSlug: string | undefined, url: string ): string {
	// If atomic site, then replace wordpress.com with wpcomstaging.com
	if ( siteSlug?.endsWith( '.wpcomstaging.com' ) ) {
		return url.replace( '.wordpress.com', '.wpcomstaging.com' );
	}
	return url;
}

function modifyCookieUrlIfAtomic(
	getUrlFromCookie: GetUrlFromCookie,
	saveUrlToCookie: SaveUrlToCookie,
	siteSlug: string | undefined
): void {
	const urlFromCookie = getUrlFromCookie();
	if ( ! urlFromCookie ) {
		return;
	}
	const updatedUrl = modifyUrlIfAtomic( siteSlug, urlFromCookie );

	if ( updatedUrl !== urlFromCookie ) {
		saveUrlToCookie( updatedUrl );
	}
}

function getRedirectUrlFromCart( cart: ResponseCart ): string | null {
	const firstProductWithUrl = cart.products.reduce(
		( mostRecent: ResponseCartProduct | null, product: ResponseCartProduct ) => {
			if ( product.extra?.afterPurchaseUrl ) {
				if ( ! mostRecent ) {
					return product;
				}
				if ( product.time_added_to_cart > mostRecent.time_added_to_cart ) {
					return product;
				}
			}
			return mostRecent;
		},
		null
	);
	debug(
		'looking for redirect url in cart products found',
		firstProductWithUrl?.extra.afterPurchaseUrl
	);
	return firstProductWithUrl?.extra.afterPurchaseUrl ?? null;
}

function isRedirectSameSite( redirectTo: string, siteSlug?: string ) {
	if ( ! siteSlug ) {
		return false;
	}
	const { hostname, pathname } = getUrlParts( redirectTo );
	// For subdirectory site, check that both hostname and subdirectory matches the siteSlug (host.name::subdirectory).
	if ( siteSlug.indexOf( '::' ) !== -1 ) {
		const slugParts = siteSlug.split( '::' );
		const hostnameFromSlug = slugParts[ 0 ];
		const subDirectoryPathFromSlug = slugParts.splice( 1 ).join( '/' );
		return (
			hostname === hostnameFromSlug && pathname?.startsWith( `/${ subDirectoryPathFromSlug }` )
		);
	}
	// For standard non-subdirectory site, check that hostname matches the siteSlug.
	return hostname === siteSlug;
}

function doesCartContainGoogleAppsWithoutDomainReceipt( cart: ResponseCart ): boolean {
	if ( ! hasGoogleApps( cart ) ) {
		return false;
	}
	const googleAppsProducts = getGoogleApps( cart );
	const domainReceiptId = googleAppsProducts[ 0 ].extra.receipt_for_domain;
	if ( ! domainReceiptId ) {
		return true;
	}
	return false;
}

function addGravatarDomainQueryParam( url: string ): string {
	return addQueryArgs( { isGravatarDomain: '1' }, url );
}
