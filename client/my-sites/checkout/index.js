import { isEnabled } from '@automattic/calypso-config';
import page from '@automattic/calypso-router';
import {
	makeLayout,
	redirectLoggedOut,
	render as clientRender,
	setLocaleMiddleware,
} from 'calypso/controller';
import { giftClaim } from 'calypso/gift-claim';
import { recordSiftScienceUser } from 'calypso/lib/siftscience';
import { STUDENT_CHECKOUT_PATH } from 'calypso/lib/signup/student-flow-redirect';
import { loggedInSiteSelection, noSite, siteSelection } from 'calypso/my-sites/controller';
import { getProfessionalEmailCheckoutUpsellPath } from 'calypso/my-sites/email/paths';
import {
	checkout,
	checkoutAkismetSiteless,
	checkoutPending,
	checkoutJetpackSiteless,
	checkoutMarketplaceSiteless,
	checkoutUnifiedSiteless,
	checkoutWpcomSiteless,
	checkoutStudioSiteless,
	checkoutGiftSiteless,
	checkoutA4ASiteless,
	checkoutA4AAgencySiteless,
	checkoutA4AAgencySite,
	selectA4AAgencySite,
	checkoutRenewalBySubscriptionId,
	checkoutThankYou,
	licensingPendingAsyncActivation,
	licensingThankYouManualActivationInstructions,
	licensingThankYouManualActivationLicenseKey,
	licensingThankYouAutoActivation,
	licensingThankYouAutoActivationCompleted,
	jetpackCheckoutThankYou,
	giftThankYou,
	wpcomGiftThankYou,
	redirectJetpackLegacyPlans,
	redirectJetpackSiteCheckoutWithoutPurchaseToken,
	redirectMyJetpack,
	redirectToSupportSession,
	upsellNudge,
	upsellRedirect,
	akismetCheckoutThankYou,
	hundredYearCheckoutThankYou,
	transferDomainToAnyUser,
	checkoutFailedPurchases,
	refreshUserSession,
	studentCheckoutRedirect,
	studioCheckoutReturn,
} from './controller';

export default function () {
	// Before every other checkout route: the claim key in the URL must not reach Sift, and
	// the gift checkout route would read `claim` as a product slug.
	page(
		[ '/checkout/gift/claim/:blogId/:key', '/checkout/gift/claim', '/checkout/gift/claim/*' ],
		giftClaim,
		makeLayout,
		clientRender
	);

	page( '/checkout*', recordSiftScienceUser );

	// Jetpack siteless checkout works logged-out, so do not include redirectLoggedOut or siteSelection.
	page(
		`/checkout/jetpack/:productSlug`,
		setLocaleMiddleware(),
		noSite,
		checkoutJetpackSiteless,
		makeLayout,
		clientRender
	);

	page(
		`/checkout/agency/referral`,
		setLocaleMiddleware(),
		noSite,
		checkoutA4ASiteless,
		makeLayout,
		clientRender
	);

	// An agency paying for its own cart from the Automattic for Agencies dashboard.
	page(
		`/checkout/agency/purchase`,
		redirectLoggedOut,
		setLocaleMiddleware(),
		noSite,
		checkoutA4AAgencySiteless,
		makeLayout,
		clientRender
	);

	// An agency launching one of its development sites: the plan for that site,
	// paid on the site's own cart.
	page(
		`/checkout/agency/purchase/:site/:product`,
		redirectLoggedOut,
		setLocaleMiddleware(),
		selectA4AAgencySite,
		checkoutA4AAgencySite,
		makeLayout,
		clientRender
	);

	page(
		'/checkout/jetpack/thank-you/licensing-pending-async-activation/:product',
		noSite,
		licensingPendingAsyncActivation,
		makeLayout,
		clientRender
	);

	page(
		'/checkout/jetpack/thank-you/licensing-auto-activate/:product',
		noSite,
		licensingThankYouAutoActivation,
		makeLayout,
		clientRender
	);

	page(
		'/checkout/jetpack/thank-you/licensing-auto-activate-completed/:product',
		noSite,
		licensingThankYouAutoActivationCompleted,
		makeLayout,
		clientRender
	);

	page(
		'/checkout/jetpack/thank-you/licensing-manual-activate/:product',
		noSite,
		licensingThankYouManualActivationInstructions,
		makeLayout,
		clientRender
	);

	page(
		'/checkout/jetpack/thank-you/licensing-manual-activate-instructions/:product',
		noSite,
		licensingThankYouManualActivationInstructions,
		makeLayout,
		clientRender
	);

	page(
		'/checkout/jetpack/thank-you/licensing-manual-activate-license-key/:product',
		noSite,
		licensingThankYouManualActivationLicenseKey,
		makeLayout,
		clientRender
	);

	page(
		`/checkout/jetpack/:siteSlug/:productSlug`,
		setLocaleMiddleware(),
		redirectJetpackSiteCheckoutWithoutPurchaseToken,
		checkout,
		makeLayout,
		clientRender
	);

	page(
		'/checkout/jetpack/thank-you/:site/:product',
		loggedInSiteSelection,
		jetpackCheckoutThankYou,
		makeLayout,
		clientRender
	);

	page(
		'/checkout/100-year/thank-you/no-site/:receiptId',
		refreshUserSession, // Load user session into state in userless checkout
		redirectLoggedOut,
		noSite,
		checkoutThankYou,
		makeLayout,
		clientRender
	);

	page(
		'/checkout/100-year/thank-you/:site/:receiptId',
		loggedInSiteSelection,
		hundredYearCheckoutThankYou,
		makeLayout,
		clientRender
	);

	page(
		`/checkout/marketplace/:productSlug`,
		setLocaleMiddleware(),
		noSite,
		checkoutMarketplaceSiteless,
		makeLayout,
		clientRender
	);

	page(
		`/checkout/marketplace/:productSlug/renew/:purchaseId`,
		setLocaleMiddleware(),
		redirectLoggedOut,
		noSite,
		checkoutMarketplaceSiteless,
		makeLayout,
		clientRender
	);

	// Must be registered before the generic /checkout/:product/renew/:purchaseId
	// route, which would otherwise read "marketplace" as the product slug.
	page(
		`/checkout/marketplace/renew/:subscriptionId`,
		setLocaleMiddleware(),
		redirectLoggedOut,
		noSite,
		checkoutMarketplaceSiteless,
		makeLayout,
		clientRender
	);

	// Passport Marketplace checkout custom URLs
	page(
		`/checkout/passport/:productSlug`,
		setLocaleMiddleware(),
		noSite,
		checkoutMarketplaceSiteless,
		makeLayout,
		clientRender
	);

	page(
		`/checkout/passport/:productSlug/renew/:purchaseId`,
		setLocaleMiddleware(),
		redirectLoggedOut,
		noSite,
		checkoutMarketplaceSiteless,
		makeLayout,
		clientRender
	);

	page(
		`/checkout/passport/renew/:subscriptionId`,
		setLocaleMiddleware(),
		redirectLoggedOut,
		noSite,
		checkoutMarketplaceSiteless,
		makeLayout,
		clientRender
	);

	// Akismet siteless checkout works logged-out, so do not include redirectLoggedOut or siteSelection.
	page(
		`/checkout/akismet/:productSlug`,
		setLocaleMiddleware(),
		noSite,
		checkoutAkismetSiteless,
		makeLayout,
		clientRender
	);

	page(
		`/checkout/akismet/:productSlug/renew/:purchaseId`,
		setLocaleMiddleware(),
		redirectLoggedOut,
		noSite,
		checkoutAkismetSiteless,
		makeLayout,
		clientRender
	);

	page(
		`/checkout/akismet/renew/:subscriptionId`,
		setLocaleMiddleware(),
		redirectLoggedOut,
		noSite,
		checkoutAkismetSiteless,
		makeLayout,
		clientRender
	);

	page(
		'/checkout/akismet/thank-you/:productSlug',
		setLocaleMiddleware(),
		redirectLoggedOut,
		noSite,
		akismetCheckoutThankYou,
		makeLayout,
		clientRender
	);

	// Onboarding unified siteless checkout with product slug
	page(
		'/checkout/unified/:productSlug',
		setLocaleMiddleware(),
		noSite,
		checkoutUnifiedSiteless,
		makeLayout,
		clientRender
	);

	// WordPress.com siteless checkout is logged-in only, so it keeps redirectLoggedOut.
	page(
		'/checkout/wpcom/:productSlug',
		setLocaleMiddleware(),
		redirectLoggedOut,
		noSite,
		checkoutWpcomSiteless,
		makeLayout,
		clientRender
	);

	// The Studio-branded entry to the same siteless checkout, logged-in only like /checkout/wpcom.
	page(
		'/checkout/studio/:productSlug',
		setLocaleMiddleware(),
		redirectLoggedOut,
		noSite,
		checkoutStudioSiteless,
		makeLayout,
		clientRender
	);

	// Buying a new plan as a gift for someone else.
	if ( isEnabled( 'checkout/wpcom-gift' ) ) {
		page(
			'/checkout/gift/:productSlug',
			setLocaleMiddleware(),
			noSite,
			checkoutGiftSiteless,
			makeLayout,
			clientRender
		);
	}

	// The renewal gift post-checkout route is for purchases not tied to a site
	// so do not include the `siteSelection` middleware.
	page( '/checkout/gift/thank-you/:site', giftThankYou, makeLayout, clientRender );

	page(
		'/checkout/domain-transfer-to-any-user/thank-you/:domain',
		redirectLoggedOut,
		transferDomainToAnyUser,
		makeLayout,
		clientRender
	);

	page(
		'/checkout/thank-you/no-site/pending/:orderId',
		refreshUserSession, // Load user session into state in userless checkout
		redirectLoggedOut,
		checkoutPending,
		makeLayout,
		clientRender
	);

	// Before the `:site` route, which would read `wpcom-gift` as a site.
	page(
		'/checkout/thank-you/wpcom-gift/:receiptId?',
		refreshUserSession, // Load user session into state in userless checkout
		redirectLoggedOut,
		noSite,
		wpcomGiftThankYou,
		makeLayout,
		clientRender
	);

	// The no-site post-checkout route is for purchases not tied to a site so do
	// not include the `siteSelection` middleware.
	page(
		'/checkout/thank-you/no-site/:receiptId?',
		refreshUserSession, // Load user session into state in userless checkout
		redirectLoggedOut,
		noSite,
		checkoutThankYou,
		makeLayout,
		clientRender
	);

	page(
		'/checkout/thank-you/:site/pending/:orderId',
		redirectLoggedOut,
		siteSelection,
		checkoutPending,
		makeLayout,
		clientRender
	);

	page(
		'/checkout/thank-you/:site/:receiptId?',
		redirectLoggedOut,
		siteSelection,
		checkoutThankYou,
		makeLayout,
		clientRender
	);

	page(
		'/checkout/thank-you/:site/:receiptId/with-gsuite/:gsuiteReceiptId',
		redirectLoggedOut,
		siteSelection,
		checkoutThankYou,
		makeLayout,
		clientRender
	);

	page(
		'/checkout/thank-you/features/:feature/:site/:receiptId?',
		redirectLoggedOut,
		siteSelection,
		checkoutThankYou,
		makeLayout,
		clientRender
	);

	page( '/checkout/failed-purchases', checkoutFailedPurchases, makeLayout, clientRender );

	// Must stay ahead of the generic `/checkout/:domainOrProduct` route below, which would
	// otherwise match this as a product slug.
	page(
		'/checkout/studio-return',
		redirectLoggedOut,
		noSite,
		studioCheckoutReturn,
		makeLayout,
		clientRender
	);

	// Also ahead of `/checkout/:domainOrProduct`, which would read `student` as a product slug.
	page( STUDENT_CHECKOUT_PATH, studentCheckoutRedirect );

	page( '/checkout/no-site/:lang?', noSite, checkout, makeLayout, clientRender );

	page(
		'/checkout/features/:feature/:domain/:plan_name?',
		redirectLoggedOut,
		siteSelection,
		checkout,
		makeLayout,
		clientRender
	);

	// For backwards compatibility, retaining the old URL structure.
	page( '/checkout/:site/add-support-session/:receiptId?', redirectToSupportSession );

	page(
		'/checkout/offer-support-session/:site?',
		redirectLoggedOut,
		siteSelection,
		upsellNudge,
		makeLayout,
		clientRender
	);

	page(
		'/checkout/offer-support-session/:receiptId/:site',
		redirectLoggedOut,
		siteSelection,
		upsellNudge,
		makeLayout,
		clientRender
	);

	page(
		'/checkout/offer-quickstart-session/:site?',
		loggedInSiteSelection,
		upsellNudge,
		makeLayout,
		clientRender
	);

	page(
		'/checkout/offer-quickstart-session/:receiptId/:site',
		redirectLoggedOut,
		siteSelection,
		upsellNudge,
		makeLayout,
		clientRender
	);

	page(
		getProfessionalEmailCheckoutUpsellPath( ':site', ':domain', ':receiptId' ),
		redirectLoggedOut,
		siteSelection,
		upsellNudge,
		makeLayout,
		clientRender
	);

	page(
		'/checkout/offer/:upsellType/:upsellMeta/:receiptId/:site',
		redirectLoggedOut,
		siteSelection,
		upsellRedirect,
		makeLayout,
		clientRender
	);

	// A renewal using only a subscription ID. The backend derives the product
	// and site info from the subscription record. Must be registered before the
	// generic two-segment /checkout/:product/:domainOrProduct route so "renew"
	// is not treated as a product slug.
	page(
		'/checkout/renew/:subscriptionId',
		redirectLoggedOut,
		noSite,
		checkoutRenewalBySubscriptionId,
		makeLayout,
		clientRender
	);

	page(
		`/checkout/:domainOrProduct`,
		setLocaleMiddleware(),
		redirectMyJetpack,
		redirectLoggedOut,
		siteSelection,
		redirectJetpackLegacyPlans,
		checkout,
		makeLayout,
		clientRender
	);

	page(
		`/checkout/:product/:domainOrProduct`,
		setLocaleMiddleware(),
		redirectMyJetpack,
		redirectLoggedOut,
		siteSelection,
		redirectJetpackLegacyPlans,
		checkout,
		makeLayout,
		clientRender
	);

	page(
		'/checkout/:product/renew/:purchaseId',
		redirectLoggedOut,
		noSite,
		checkout,
		makeLayout,
		clientRender
	);

	page(
		'/checkout/:product/renew/:purchaseId/:domain',
		redirectLoggedOut,
		siteSelection,
		checkout,
		makeLayout,
		clientRender
	);

	// Renewal gift purchases work without a site, so do not include the
	// `siteSelection` middleware.
	page( '/checkout/:product/gift/:purchaseId', noSite, checkout, makeLayout, clientRender );

	page(
		'/checkout/:site/with-gsuite/:domain/:receiptId?',
		redirectLoggedOut,
		siteSelection,
		makeLayout,
		clientRender
	);

	// Visiting /checkout without a plan or product should be redirected to /plans
	page( '/checkout', '/plans' );

	page( '/checkout*', redirectLoggedOut );
}
