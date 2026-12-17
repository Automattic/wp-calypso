import { useStripe } from '@automattic/calypso-stripe';
import colorStudio from '@automattic/color-studio';
import { CheckoutProvider, checkoutTheme } from '@automattic/composite-checkout';
import { Step } from '@automattic/onboarding';
import { useShoppingCart } from '@automattic/shopping-cart';
import {
	isValueTruthy,
	getContactDetailsType,
	filterAppropriatePaymentMethods,
	translateCheckoutPaymentMethodToWpcomPaymentMethod,
	translateCheckoutPaymentMethodToTracksPaymentMethod,
} from '@automattic/wpcom-checkout';
import { VGSCollectProvider } from '@vgs/collect-js-react';
import debugFactory from 'debug';
import DOMPurify from 'dompurify';
import { useTranslate } from 'i18n-calypso';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useCheckoutMigrationIntroductoryOfferSticker } from 'calypso/data/site-migration/use-checkout-migration-introductory-offer-sticker';
import { useInitialIsInStepContainerV2FlowContext } from 'calypso/layout/utils';
import { recordAddEvent } from 'calypso/lib/analytics/cart';
import PageViewTracker from 'calypso/lib/analytics/page-view-tracker';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { isWcMobileApp } from 'calypso/lib/mobile-app';
import useSiteDomains from 'calypso/my-sites/checkout/src/hooks/use-site-domains';
import useActOnceOnStrings from '../hooks/use-act-once-on-strings';
import useAddProductsFromUrl from '../hooks/use-add-products-from-url';
import useCheckoutFlowTrackKey from '../hooks/use-checkout-flow-track-key';
import {
	CheckoutHostProvider,
	type CheckoutReturnUrls,
	type CheckoutLeaveRequest,
	type CheckoutQuantityChange,
	type CheckoutNotices,
	type CheckoutSignupFlow,
} from '../hooks/use-checkout-host';
import { isJetpackNotAtomicSite, useCheckoutSite } from '../hooks/use-checkout-site';
import useCountryList from '../hooks/use-country-list';
import useCreatePaymentMethods from '../hooks/use-create-payment-methods';
import { existingCardPrefix } from '../hooks/use-create-payment-methods/use-create-existing-cards';
import { existingPayPalPPCPPrefix } from '../hooks/use-create-payment-methods/use-create-existing-paypal-ppcp';
import useCreatePaymentSubmittedAndProcessingCallback from '../hooks/use-create-payment-submitted-and-processing-callback';
import useDetectedCountryCode from '../hooks/use-detected-country-code';
import useGetThankYouUrl from '../hooks/use-get-thank-you-url';
import { useHasNonRenewableDomainError } from '../hooks/use-has-non-renewable-domain-error';
import { useHasWrongAccountRenewalError } from '../hooks/use-has-wrong-account-renewal-error';
import usePrepareProductsForCart from '../hooks/use-prepare-products-for-cart';
import useRecordCartLoaded from '../hooks/use-record-cart-loaded';
import useRecordCheckoutLoaded from '../hooks/use-record-checkout-loaded';
import useRemoveFromCartAndRedirect from '../hooks/use-remove-from-cart-and-redirect';
import { useStoredPaymentMethods } from '../hooks/use-stored-payment-methods';
import { logStashLoadErrorEvent, logStashEvent, convertErrorToString } from '../lib/analytics';
import { getApplePayFlowProps } from '../lib/apple-pay-flow';
import blikProcessor from '../lib/blik-processor';
import {
	recaptchaClientIdStore,
	resolvedRenewalDataStore,
	useContactDetails,
	useWpcomGiftDetails,
	wpcomGiftDetailsStore,
} from '../lib/checkout-stores';
import { forgetClaimedPreview, rememberClaimedPreview } from '../lib/claimed-preview';
import existingCardProcessor from '../lib/existing-card-processor';
import existingPayPalPPCPProcessor from '../lib/existing-paypal-ppcp-processor';
import freePurchaseProcessor from '../lib/free-purchase-processor';
import genericRedirectProcessor from '../lib/generic-redirect-processor';
import { getCheckoutSiteSlug } from '../lib/get-checkout-site-slug';
import { getSitelessCheckoutTypeFromCart } from '../lib/get-siteless-checkout-type-from-cart';
import multiPartnerCardProcessor from '../lib/multi-partner-card-processor';
import { payPalJsProcessor } from '../lib/paypal-js-processor';
import { pixAutomaticoProcessor } from '../lib/pix-automatico-processor';
import { pixProcessor } from '../lib/pix-processor';
import {
	forgetSignupPurchase,
	recordSignupRegistration,
	rememberSignupPurchase,
} from '../lib/single-page-signup-tracks';
import stripeWalletProcessor from '../lib/stripe-wallet-processor';
import { translateResponseCartToWPCOMCart } from '../lib/translate-cart';
import upiProcessor from '../lib/upi-processor';
import { useValueStore } from '../lib/value-store';
import weChatProcessor from '../lib/we-chat-processor';
import webPayProcessor from '../lib/web-pay-processor';
import {
	addWpcomGiftDetailsToCart,
	restoreWpcomGiftDetailsAfterLogin,
} from '../lib/wpcom-gift-details';
import { CheckoutLoadingPlaceholder } from './checkout-loading-placeholder';
import CheckoutMainContent from './checkout-main-content';
import {
	CheckoutRedesignIdeasContext,
	getCheckoutRedesignIdeas,
	getCheckoutRedesignTheme,
	getRequestedSignupPlan,
	isRequestedDomainSignup,
	getSignupSiteParams,
	isEligibleForCheckoutRedesign,
	isExistingSiteCart,
	paymentErrorStore,
	useCheckoutRedesignVariant,
	useDomainSignupCartMemory,
	useSignupCartMemory,
	useMarkSignupCheckout,
} from './checkout-redesign';
import { useChosenDomain } from './claim-preview/use-chosen-domain';
import { usePreviewSite } from './claim-preview/use-preview-site';
import { OnChangeItemVariant } from './item-variation-picker';
import JetpackProRedirectModal from './jetpack-pro-redirect-modal';
import PrePurchaseNotices from './prepurchase-notices';
import type { CheckoutRedesignPreview } from './checkout-redesign';
import type { PaymentProcessorOptions } from '../types/payment-processors';
import type { User } from '@automattic/api-core';
import type {
	CheckoutPageErrorCallback,
	PaymentEventCallbackArguments,
	PaymentMethod,
} from '@automattic/composite-checkout';
import type { CartKey, MinimalRequestCartProduct, ResponseCart } from '@automattic/shopping-cart';
import type { CheckoutPaymentMethodSlug, SitelessCheckoutType } from '@automattic/wpcom-checkout';
import type { TranslateResult } from 'i18n-calypso';

const { colors } = colorStudio;
const debug = debugFactory( 'calypso:checkout-main' );

export interface CheckoutMainProps extends CheckoutReturnUrls {
	cartKey: CartKey;
	siteSlug: string | undefined;
	siteId: number | undefined;
	/** The logged-in user, or `null` when checkout is logged out. */
	user: User | null;
	productAliasFromUrl?: string | undefined;
	productSourceFromUrl?: string;
	/** The AI agent session that generated the checkout link, for purchase attribution. */
	aiSessionIdFromUrl?: string;
	redirectTo?: string | undefined;
	feature?: string | undefined;
	plan?: string | undefined;
	purchaseId?: number | string | undefined;
	couponCode?: string | undefined;
	isComingFromUpsell?: boolean;
	isLoggedOutCart?: boolean;
	isNoSiteCart?: boolean;
	isGiftPurchase?: boolean;
	/** Whether this is an agency paying for its own cart (see `useIsAgencyPurchase()`). */
	isAgencyPurchase?: boolean;
	sitelessCheckoutType?: SitelessCheckoutType;
	jetpackSiteSlug?: string;
	jetpackPurchaseToken?: string;
	isUserComingFromLoginForm?: boolean;
	/** Reports whether the form is SUBMITTING, including payment preparation and transaction processing. */
	onFormSubmittingChange?: ( isFormSubmitting: boolean ) => void;
	connectAfterCheckout?: boolean;
	/**
	 * `fromSiteSlug` is the Jetpack site slug passed from the site via url query arg (into
	 * checkout), for use cases when the site slug cannot be retrieved from state, ie- when there
	 * is not a site in context, such as in siteless checkout. As opposed to `siteSlug` which is
	 * the site slug present when the site is in context (ie- when site is connected and user is
	 * logged in).
	 */
	fromSiteSlug?: string;
	adminUrl?: string;
	/** What the flow that sent the buyer to checkout told it, if any. */
	signupFlow: CheckoutSignupFlow | null;
	/** Whether checkout shows Gravatar's branding, for a Gravatar domain purchase. */
	isGravatarDomain: boolean;
	/** A checkout redesign arm to preview, as the host read it from its URL (outside production). */
	checkoutRedesignPreview?: CheckoutRedesignPreview | null;
	/** A preview site made without an account, to claim before paying. The purchase is for it. */
	claimPreviewId?: number;
	/**
	 * Whether leaving with `step: 'plans'` goes somewhere the buyer can pick another plan
	 * (see `useCanChangePlan()`). Defaults to `false`.
	 */
	canChangePlan?: boolean;
	/** Takes the buyer wherever they go when they leave without paying (see `useCheckoutLeave()`). */
	onLeave: ( request: CheckoutLeaveRequest ) => void;
	/** Logs the buyer out, then sends them to `redirectTo` (see `useCheckoutLogOut()`). */
	logOut: ( redirectTo: string ) => void;
	/**
	 * Called with the product in the cart and its quantity when the cart loads and after each
	 * change, even if they're the same (see `useCheckoutQuantityChange()`).
	 */
	onQuantityChange: ( change: CheckoutQuantityChange ) => void;
	/** Shows the buyer notices, like payment errors (see `useCheckoutNotices()`). */
	notices: CheckoutNotices;
}

export default function CheckoutMain( {
	cartKey,
	siteSlug,
	siteId: siteIdFromHost,
	user,
	productAliasFromUrl,
	productSourceFromUrl,
	aiSessionIdFromUrl,
	redirectTo,
	feature,
	plan,
	purchaseId,
	couponCode: couponCodeFromUrl,
	isComingFromUpsell,
	isLoggedOutCart,
	isNoSiteCart,
	isGiftPurchase,
	isAgencyPurchase,
	sitelessCheckoutType,
	jetpackSiteSlug,
	jetpackPurchaseToken,
	isUserComingFromLoginForm,
	checkoutRedesignPreview = null,
	claimPreviewId,
	onFormSubmittingChange,
	connectAfterCheckout,
	fromSiteSlug,
	adminUrl,
	getCheckoutUrl,
	pendingPageOrigin,
	signupFlow,
	isGravatarDomain,
	canChangePlan,
	onLeave,
	logOut,
	onQuantityChange,
	notices,
}: CheckoutMainProps ) {
	const translate = useTranslate();
	const { previewSite, isLoading: isPreviewSiteLoading } = usePreviewSite( claimPreviewId );

	// A logged-out checkout can create a site along with the account before the
	// transaction; from then on, the purchase is for that site.
	const [ createdSiteId, setCreatedSiteId ] = useState< number | undefined >();
	const siteId = createdSiteId ?? siteIdFromHost;

	const { data: site, isLoading: isSiteLoading } = useCheckoutSite( siteId );
	const isJetpackNotAtomic = isJetpackNotAtomicSite( site ) || sitelessCheckoutType === 'jetpack';

	/**
	 * The definition of what makes "siteless checkout" varies considerably.
	 *
	 * All subscriptions must be assigned to a user and a site before or during
	 * their purchase, but which site is used and when that site is created
	 * differentiates the flows.
	 *
	 * If `sitelessCheckoutType` is set, then this checkout is siteless, which
	 * also means that the shopping cart has no `blog_id` set. However,
	 * sometimes a `blog_id` will be set automatically on the server by the
	 * shopping cart (for example, if the cart item is a renewal and the site
	 * has not already been provided in the checkout URL).
	 *
	 * Unified siteless checkout (siteless checkout for wpcom products) creates
	 * one site per purchase. Jetpack siteless checkout and Domain-only flows
	 * have a holding site created during the transactions endpoint, one per
	 * purchase (although the created sites are flagged in special ways).
	 *
	 * The same is true for Akismet, A4A, and Marketplace siteless checkout but
	 * for these we only create one holding site per user and that is re-used
	 * for additional purchases.
	 *
	 * Gift purchases (renewals for another user's subscription) are also
	 * siteless in the sense that no `blog_id` is set when they are in the
	 * cart, but they are renewing a subscription on an existing site.
	 *
	 * Logged-out siteless checkout flows include a temporary userless and
	 * siteless cart but then create a user just in time before the transaction
	 * is submitted, and therefore their carts always have a user by the time
	 * they are processed. Sometimes a site is also created when the user is
	 * created (this happens if createUserAndSiteBeforeTransaction is true AND
	 * newSiteParams is set in the createAccount helper) in which case the
	 * transaction is also submitted with a `blog_id` and no site is created
	 * during the transaction itself.
	 */
	const createUserAndSiteBeforeTransaction = ( () => {
		if ( sitelessCheckoutType && cartKey === 'no-user' ) {
			return true;
		}
		return false;
	} )();

	const { stripe, stripeConfiguration, isStripeLoading, stripeLoadingError } = useStripe();
	const updatedSiteSlug = getCheckoutSiteSlug( {
		siteSlug,
		sitelessCheckoutType,
		jetpackSiteSlug,
	} );

	const showErrorMessageBriefly = useCallback(
		( error: TranslateResult ) => {
			debug( 'error', error );
			notices.showNotice( {
				status: 'error',
				content: error || translate( 'An error occurred during your purchase.' ),
				duration: 5000,
			} );
		},
		[ notices, translate ]
	);

	const countriesList = useCountryList();

	const checkoutContext = {
		isJetpackNotAtomic,
		isGravatarDomain,
		isWooMobileApp: isWcMobileApp(),
		// `flow=coming_from_login` is the sign-in link's way back, not a flow that
		// sent the buyer: single-page signup carries on after it.
		signupFlowName: isUserComingFromLoginForm ? null : signupFlow?.name,
	};
	const isSiteCart = isExistingSiteCart( { cartKey, sitelessCheckoutType } );
	const isStepContainerV2 = useInitialIsInStepContainerV2FlowContext();
	const signupRequest = {
		...checkoutContext,
		isStepContainerV2,
		preview: checkoutRedesignPreview,
		cartKey,
		sitelessCheckoutType,
		productAlias: productAliasFromUrl,
		purchaseId,
		isGiftPurchase,
	};
	const signupPlan = getRequestedSignupPlan( signupRequest );
	const domainCartMemory = useDomainSignupCartMemory(
		checkoutRedesignPreview?.variant === 'single_page_signup_domains'
	);
	// Someone signed in gets it only with domains handed over in this tab: they
	// started signed out, then signed in or had their account made here.
	const domainSignupRequested =
		isRequestedDomainSignup( signupRequest ) &&
		( ( ! user && !! isLoggedOutCart ) || !! domainCartMemory.savedCart );
	const isSignupRequested = !! signupPlan || domainSignupRequested;
	const isSignupPreview =
		!! checkoutRedesignPreview &&
		getCheckoutRedesignIdeas( checkoutRedesignPreview.variant ).isSignup;
	const preview = isSignupPreview && ! isSignupRequested ? null : checkoutRedesignPreview;

	const planCartMemory = useSignupCartMemory( {
		// The server keeps a site's cart.
		isEnabled: !! signupPlan && ! isSiteCart,
		productAlias: productAliasFromUrl,
		isUserComingFromLoginForm: !! isUserComingFromLoginForm,
	} );
	const { savedCart, rememberCart, forgetCart } = domainSignupRequested
		? domainCartMemory
		: planCartMemory;
	const hasNoDomainsToBuy = domainSignupRequested && ! savedCart;
	// A signed-out buyer's slug is `no-user`, which the pages after payment would
	// look up as a site. By then domain signup has made the account, and no site.
	const postCheckoutSiteSlug = domainSignupRequested ? 'no-site' : updatedSiteSlug;

	const {
		productsForCart: productsFromUrl,
		isLoading: areCartProductsPreparing,
		error: cartProductPrepError,
		addingRenewals,
	} = usePrepareProductsForCart( {
		cartKey,
		productAliasFromUrl: signupPlan?.product ?? productAliasFromUrl,
		skipProducts: domainSignupRequested,
		purchaseId,
		sitelessCheckoutType,
		isLoggedOutCart,
		isNoSiteCart,
		jetpackSiteSlug,
		jetpackPurchaseToken,
		source: productSourceFromUrl,
		aiSessionId: aiSessionIdFromUrl,
		isGiftPurchase,
	} );
	const productsForCart = savedCart?.products ?? productsFromUrl;

	const {
		applyCoupon,
		replaceProductInCart,
		isLoading: isLoadingCart,
		isPendingUpdate: isCartPendingUpdate,
		responseCart,
		loadingError: cartLoadingError,
		loadingErrorType: cartLoadingErrorType,
		addProductsToCart,
		reloadFromServer,
	} = useShoppingCart( cartKey );

	const { shouldSetMigrationSticker, isLoading: isStickerLoading } =
		useCheckoutMigrationIntroductoryOfferSticker( siteId, reloadFromServer );

	// For siteless checkouts, possibly get the blog ID from the cart response
	// in cases where the server has assigned it automatically. If so, we
	// override the blog ID set in the checkout URL (if any).
	const updatedSiteId = sitelessCheckoutType
		? parseInt( String( responseCart.blog_id ), 10 )
		: siteId;

	const isInitialCartLoading = useAddProductsFromUrl( {
		cartKey,
		isLoadingCart,
		isCartPendingUpdate,
		productsForCart,
		areCartProductsPreparing,
		couponCodeFromUrl: hasNoDomainsToBuy ? undefined : savedCart?.coupon || couponCodeFromUrl,
		replaceInitialProducts: domainSignupRequested,
		applyCoupon,
		addProductsToCart,
		addingRenewals,
	} );

	// A renewal by subscription ID alone has no siteless type in its URL, so
	// checkout's own analytics and the header take it from the cart. Google
	// Analytics still follows the URL: its Akismet property is only configured
	// on Akismet paths.
	const isRenewalBySubscriptionId =
		!! purchaseId && ! productAliasFromUrl && ! sitelessCheckoutType;
	const resolvedSitelessCheckoutType = isRenewalBySubscriptionId
		? getSitelessCheckoutTypeFromCart( responseCart )
		: sitelessCheckoutType;

	useEffect( () => {
		if ( ! isRenewalBySubscriptionId || isInitialCartLoading ) {
			return;
		}
		resolvedRenewalDataStore.set( { sitelessCheckoutType: resolvedSitelessCheckoutType } );
		return () => resolvedRenewalDataStore.reset();
	}, [ isRenewalBySubscriptionId, isInitialCartLoading, resolvedSitelessCheckoutType ] );

	useEffect( () => {
		if ( isUserComingFromLoginForm ) {
			restoreWpcomGiftDetailsAfterLogin();
		}
	}, [ isUserComingFromLoginForm ] );

	useEffect( () => () => wpcomGiftDetailsStore.reset(), [] );

	const checkoutFlow = useCheckoutFlowTrackKey( {
		hasJetpackSiteSlug: !! jetpackSiteSlug,
		sitelessCheckoutType: resolvedSitelessCheckoutType,
		isJetpackNotAtomic,
		isLoggedOutCart,
		isUserComingFromLoginForm,
	} );

	useRecordCartLoaded( {
		responseCart,
		productsForCart,
		isInitialCartLoading,
	} );

	const { allowedPaymentMethods } = useMemo(
		() => translateResponseCartToWPCOMCart( responseCart ),
		[ responseCart ]
	);

	const domains = useSiteDomains( siteId );

	// IMPORTANT NOTE: This will be called BEFORE checkout completes because of
	// redirect payment methods like PayPal. They will redirect directly to the
	// post-checkout page decided by `getThankYouUrl` and therefore must be
	// passed the post-checkout URL before the transaction begins.
	const getThankYouUrlBase = useGetThankYouUrl( {
		siteSlug: postCheckoutSiteSlug,
		siteId,
		redirectTo,
		purchaseId,
		feature,
		cart: responseCart,
		isJetpackNotAtomic,
		productAliasFromUrl,
		hideNudge: !! isComingFromUpsell,
		sitelessCheckoutType,
		domains,
		connectAfterCheckout,
		adminUrl,
		fromSiteSlug,
		isGravatarDomain,
	} );

	const getThankYouUrl = useCallback( () => {
		const url = getThankYouUrlBase();
		logStashEvent( 'thank you url generated', { url }, 'info' );
		return url;
	}, [ getThankYouUrlBase ] );

	const contactDetailsType = getContactDetailsType( responseCart );

	useDetectedCountryCode( user?.user_ip_country_code );

	// Record errors adding products to the cart
	useActOnceOnStrings( [ cartProductPrepError ].filter( isValueTruthy ), ( messages ) => {
		messages.forEach( ( message ) => {
			logStashEvent( 'calypso_composite_checkout_products_load_error', {
				error_message: String( message ),
			} );
			recordTracksEvent( 'calypso_checkout_composite_products_load_error', {
				error_message: String( message ),
			} );
		} );
	} );

	useActOnceOnStrings( [ cartLoadingError ].filter( isValueTruthy ), ( messages ) => {
		messages.forEach( ( message ) => {
			logStashEvent( 'calypso_checkout_composite_cart_error', {
				type: cartLoadingErrorType ?? '',
				message,
			} );
			recordTracksEvent( 'calypso_checkout_composite_cart_error', {
				error_type: cartLoadingErrorType,
				error_message: String( message ),
			} );
		} );
	} );

	// Display errors. These notices share an ID so that a new one replaces the
	// last rather than stacking; that means each notice must render every error
	// currently active, not just the ones which have changed.
	const errorsToDisplay = [
		cartLoadingError,
		stripeLoadingError?.message,
		cartProductPrepError,
	].filter( isValueTruthy );
	useActOnceOnStrings( errorsToDisplay, () => {
		notices.showNotice( {
			id: 'checkout-cart-error',
			status: 'error',
			content: errorsToDisplay.map( ( message ) => <p key={ message }>{ message }</p> ),
		} );
	} );

	const responseCartErrors = responseCart.messages?.errors ?? [];

	// A renewal for a subscription owned by another account gets its own screen
	// rather than the generic empty cart page, because there is something the
	// customer can do about it.
	const isWrongAccountRenewal = useHasWrongAccountRenewalError( responseCart );

	// Likewise for a domain renewal that arrived too late to be a renewal at
	// all: the customer can still go and look for another domain.
	const isNonRenewableDomain = useHasNonRenewableDomainError( responseCart );

	const areThereErrors =
		[ ...responseCartErrors, cartLoadingError, cartProductPrepError ].filter( isValueTruthy )
			.length > 0;

	// Leaving single-page signup, by Back or by emptying the cart, goes to the
	// pricing page. Set from the address, not the arm, which an empty cart ends.
	// A site's checkout is left as any other: `cancel_to`, or the site's plans.
	useMarkSignupCheckout( !! signupPlan && ! isSiteCart, previewSite?.url );
	const previewDomain = useChosenDomain( responseCart.products );
	const leaveAfterRemovingProduct = useCallback(
		( request: CheckoutLeaveRequest ) => {
			if ( domainSignupRequested ) {
				forgetCart();
			}
			onLeave( request );
		},
		[ domainSignupRequested, forgetCart, onLeave ]
	);
	const { isRemovingProductFromCart, removeProductFromCartAndMaybeRedirect } =
		useRemoveFromCartAndRedirect( cartKey, leaveAfterRemovingProduct );

	const isForBusiness = responseCart?.tax?.location?.is_for_business ?? false;

	const {
		paymentMethods: storedCards,
		isLoading: isLoadingStoredCards,
		error: storedCardsError,
	} = useStoredPaymentMethods( {
		isLoggedOut: isLoggedOutCart,
		type: 'all',
		isForBusiness,
	} );

	// If tax_location->is_for_business is set to true, then only business
	// cards will show in Checkout. We should announce this filtering to the
	// user which these variables will do.
	const areStoredCardsFiltered = isForBusiness;
	const isBusinessCardsFilterEmpty = isForBusiness && storedCards.length ? false : true;

	useActOnceOnStrings( [ storedCardsError ].filter( isValueTruthy ), ( messages ) => {
		messages.forEach( ( message ) => {
			recordTracksEvent( 'calypso_checkout_composite_stored_card_error', {
				error_message: String( message ),
			} );
		} );
	} );

	const checkoutRedesign = useCheckoutRedesignVariant( {
		// Jetpack eligibility comes from the site, which loads separately.
		isEligibilityLoading: isInitialCartLoading || isSiteLoading,
		preview,
		// An empty cart shows the empty cart page, not an arm.
		isEligible:
			responseCart.products.length > 0 &&
			isEligibleForCheckoutRedesign( {
				responseCart,
				cartKey,
				sitelessCheckoutType: resolvedSitelessCheckoutType,
				...checkoutContext,
				includeGiftsAndRenewals: !! preview?.includeGiftsAndRenewals,
				previewVariant: preview?.variant,
			} ),
	} );
	const checkoutRedesignVariant = checkoutRedesign.variant;
	const {
		isSignup: isSinglePage,
		isDomainSignup,
		shouldHideCardholderName,
	} = getCheckoutRedesignIdeas( checkoutRedesignVariant );
	// Buying makes the account when signed out, and with a plan the site.
	const isSignup = isSinglePage && ! isSiteCart;
	// The arm waits for the cart. Until then a signup address already gets
	// signup's loading screen; if the cart turns out not to fit, control takes over.
	const shownVariant =
		isSignupRequested && preview && checkoutRedesign.source === 'pending'
			? preview.variant
			: checkoutRedesignVariant;
	// With nothing handed over, the cart can only hold domains from before.
	const canSaveCart =
		isSignup &&
		! hasNoDomainsToBuy &&
		! isInitialCartLoading &&
		! isLoadingCart &&
		! isCartPendingUpdate &&
		! cartLoadingError;
	useEffect( () => {
		if ( canSaveCart ) {
			rememberCart( responseCart );
		}
	}, [ canSaveCart, rememberCart, responseCart ] );

	// A failed payment belongs to this visit: opening checkout again starts clean.
	useEffect( () => () => paymentErrorStore.set( null ), [] );

	const currentTaxCountryCode = responseCart.tax.location.country_code;

	const paymentMethodObjects = useCreatePaymentMethods( {
		cartKey,
		contactDetailsType,
		currentTaxCountryCode,
		isStripeLoading,
		stripeLoadingError,
		stripeConfiguration,
		stripe,
		storedCards,
		shouldHideCardholderName,
	} );
	debug( 'created payment method objects', paymentMethodObjects );

	// Once we pass paymentMethods into CheckoutMain, we should try to avoid
	// changing them because it can cause awkward UX. Here we try to wait for
	// them to be all finished loading before we pass them along.
	const arePaymentMethodsLoading =
		responseCart.products.length < 1 ||
		isInitialCartLoading ||
		// Only wait for stored cards to load if we are using cards
		( allowedPaymentMethods.includes( 'card' ) && isLoadingStoredCards );

	const contactDetails = useContactDetails();
	const wpcomGiftDetails = useWpcomGiftDetails();
	const recaptchaClientId = useValueStore( recaptchaClientIdStore );

	const paymentMethods = arePaymentMethodsLoading
		? []
		: filterAppropriatePaymentMethods( {
				paymentMethodObjects,
				allowedPaymentMethods,
			} );
	debug( 'filtered payment method objects', paymentMethods );

	const { analyticsPath, analyticsProps } = getAnalyticsPath(
		purchaseId,
		productAliasFromUrl,
		// Siteless checkouts have no site slug, as on their own renewal paths.
		resolvedSitelessCheckoutType !== sitelessCheckoutType ? undefined : updatedSiteSlug,
		feature,
		plan,
		resolvedSitelessCheckoutType,
		checkoutFlow
	);

	const changeSelection = useCallback< OnChangeItemVariant >(
		( uuidToReplace, newProductSlug, newProductId, newProductVolume ) => {
			recordTracksEvent( 'calypso_checkout_composite_plan_length_change', {
				new_product_slug: newProductSlug,
				volume: newProductVolume,
			} );

			replaceProductInCart( uuidToReplace, {
				product_slug: newProductSlug,
				product_id: newProductId,
				// Since volume is optional, only add it if it's defined
				...( newProductVolume && { volume: newProductVolume } ),
			} ).catch( () => {
				// Nothing needs to be done here. CartMessages will display the error to the user.
			} );
		},
		[ replaceProductInCart ]
	);

	const addItemAndLog: ( item: MinimalRequestCartProduct ) => void = useCallback(
		( cartItem ) => {
			try {
				recordAddEvent( cartItem );
			} catch ( error ) {
				logStashEvent( 'checkout_add_product_analytics_error', {
					error: String( error ),
				} );
			}
			addProductsToCart( [ cartItem ] ).catch( () => {
				// Nothing needs to be done here. CartMessages will display the error to the user.
			} );
		},
		[ addProductsToCart ]
	);

	const isAkismetSitelessCheckout = responseCart.products.some(
		( product ) => product.extra.isAkismetSitelessCheckout
	);
	const includeDomainDetails = contactDetailsType === 'domain';
	const includeGSuiteDetails = contactDetailsType === 'gsuite';

	const dataForProcessor: PaymentProcessorOptions = useMemo(
		() => ( {
			contactDetails,
			createUserAndSiteBeforeTransaction,
			claimPreviewId,
			getThankYouUrl,
			includeDomainDetails,
			includeGSuiteDetails,
			responseCart: addWpcomGiftDetailsToCart( responseCart, wpcomGiftDetails ),
			// A preview to claim is the site. Otherwise, the logged-out cart never
			// learns the ID of a site this checkout created, so without it a retry
			// after a decline would create another.
			siteId: claimPreviewId ?? ( isSignup ? createdSiteId : undefined ) ?? updatedSiteId,
			onSiteCreated: setCreatedSiteId,
			...( isSignup && {
				shouldCreateSite: ! isDomainSignup,
				defaultSiteParams: getSignupSiteParams( String( translate( 'My Site' ) ) ),
				onAccountCreated: ( account ) => recordSignupRegistration( { ...account, isDomainSignup } ),
			} ),
			siteSlug: postCheckoutSiteSlug,
			stripeConfiguration,
			stripe,
			recaptchaClientId,
			fromSiteSlug,
			isJetpackNotAtomic,
			isAkismetSitelessCheckout,
			getCheckoutUrl,
			pendingPageOrigin,
		} ),
		[
			contactDetails,
			createUserAndSiteBeforeTransaction,
			claimPreviewId,
			getThankYouUrl,
			includeDomainDetails,
			includeGSuiteDetails,
			responseCart,
			wpcomGiftDetails,
			isSignup,
			isDomainSignup,
			createdSiteId,
			translate,
			updatedSiteId,
			stripe,
			stripeConfiguration,
			postCheckoutSiteSlug,
			recaptchaClientId,
			fromSiteSlug,
			isJetpackNotAtomic,
			isAkismetSitelessCheckout,
			getCheckoutUrl,
			pendingPageOrigin,
		]
	);

	const paymentProcessors = useMemo(
		() => ( {
			'apple-pay': ( transactionData: unknown ) =>
				webPayProcessor( 'apple-pay', transactionData, dataForProcessor ),
			'google-pay': ( transactionData: unknown ) =>
				webPayProcessor( 'google-pay', transactionData, dataForProcessor ),
			'free-purchase': () => freePurchaseProcessor( dataForProcessor ),
			card: ( transactionData: unknown ) =>
				multiPartnerCardProcessor( transactionData, dataForProcessor, {
					translate,
				} ),
			pix: ( transactionData: unknown ) =>
				pixProcessor( transactionData, dataForProcessor, translate ),
			pix_automatico: ( transactionData: unknown ) =>
				pixAutomaticoProcessor( transactionData, dataForProcessor, translate ),
			alipay: ( transactionData: unknown ) =>
				genericRedirectProcessor( 'alipay', transactionData, dataForProcessor ),
			p24: ( transactionData: unknown ) =>
				genericRedirectProcessor( 'p24', transactionData, dataForProcessor ),
			bancontact: ( transactionData: unknown ) =>
				genericRedirectProcessor( 'bancontact', transactionData, dataForProcessor ),
			wechat: ( transactionData: unknown ) =>
				weChatProcessor( transactionData, dataForProcessor, translate ),
			ideal: ( transactionData: unknown ) =>
				genericRedirectProcessor( 'ideal', transactionData, dataForProcessor ),
			sofort: ( transactionData: unknown ) =>
				genericRedirectProcessor( 'sofort', transactionData, dataForProcessor ),
			eps: ( transactionData: unknown ) =>
				genericRedirectProcessor( 'eps', transactionData, dataForProcessor ),
			'stripe-upi': ( transactionData: unknown ) =>
				upiProcessor( transactionData, dataForProcessor, translate ),
			'stripe-gopay': ( transactionData: unknown ) =>
				genericRedirectProcessor( 'stripe-gopay', transactionData, dataForProcessor ),
			'stripe-blik': ( transactionData: unknown ) =>
				blikProcessor( transactionData, dataForProcessor, translate ),
			'stripe-wallet': ( transactionData: unknown ) =>
				stripeWalletProcessor( transactionData, dataForProcessor ),
			'existing-card': ( transactionData: unknown ) =>
				existingCardProcessor( transactionData, dataForProcessor ),
			'existing-card-ebanx': ( transactionData: unknown ) =>
				existingCardProcessor( transactionData, dataForProcessor ),
			'existing-paypal-ppcp': ( transactionData: unknown ) =>
				existingPayPalPPCPProcessor( transactionData, dataForProcessor ),
			'paypal-js': ( transactionData: unknown ) =>
				payPalJsProcessor( transactionData, dataForProcessor ),
		} ),
		[ dataForProcessor, translate ]
	);

	// Gravatar Theme
	let gravatarColors = {};
	let gravatarFontWeights = {};
	if ( isGravatarDomain ) {
		gravatarColors = {
			primary: '#1d4fc4',
			primaryBorder: '#001c5f',
			primaryOver: '#002e9b',
			success: '#1d4fc4',
			discount: '#1d4fc4',
		};

		gravatarFontWeights = {
			bold: '700',
		};
	}

	// Jetpack Theme
	const jetpackColors = isJetpackNotAtomic
		? {
				primary: colors[ 'Jetpack Green' ],
				primaryBorder: colors[ 'Jetpack Green 80' ],
				primaryOver: colors[ 'Jetpack Green 60' ],
				success: colors[ 'Jetpack Green' ],
				discount: colors[ 'Jetpack Green' ],
				highlight: colors[ 'WordPress Blue 50' ],
				highlightBorder: colors[ 'WordPress Blue 80' ],
				highlightOver: colors[ 'WordPress Blue 60' ],
			}
		: {};

	// A4A Theme
	const a4aColors =
		sitelessCheckoutType === 'a4a'
			? {
					primary: colors[ 'Automattic Blue' ],
					primaryBorder: colors[ 'Automattic Blue 80' ],
					primaryOver: colors[ 'Automattic Blue 60' ],
					highlight: colors[ 'Automattic Blue 50' ],
					highlightBorder: colors[ 'Automattic Blue 80' ],
					highlightOver: colors[ 'Automattic Blue 60' ],
				}
			: {};

	const theme = {
		...checkoutTheme,
		colors: { ...checkoutTheme.colors, ...gravatarColors, ...jetpackColors, ...a4aColors },
		weights: { ...checkoutTheme.weights, ...gravatarFontWeights },
	};

	// This variable determines if we see the loading page or if checkout can
	// render its steps.
	//
	// Note that this does not prevent everything inside `CheckoutProvider` from
	// rendering, only everything inside `CheckoutStepGroup`. This is because
	// this variable is used to set the `FormStatus` to `FormStatus::LOADING`.
	//
	// These conditions do not need to be true if the cart is empty. The empty
	// cart page will show itself based on `shouldShowEmptyCartPage()` which has
	// its own set of conditions and is not affected by this list.
	//
	// Be careful what you add to this variable because it will slow down
	// checkout's apparent load time. If something can be loaded async inside
	// checkout, do that instead.
	const checkoutLoadingConditions: Array< { name: string; isLoading: boolean } > = [
		{ name: translate( 'Loading cart' ), isLoading: isInitialCartLoading },
		{ name: translate( 'Loading saved payment methods' ), isLoading: arePaymentMethodsLoading },
		{ name: translate( 'Initializing payment methods' ), isLoading: paymentMethods.length < 1 },
		{
			name: translate( 'Preparing products for cart' ),
			isLoading: responseCart.products.length < 1,
		},
		{ name: translate( 'Loading countries list' ), isLoading: countriesList.length < 1 },
		{ name: translate( 'Loading Site' ), isLoading: isSiteLoading || isPreviewSiteLoading },
		{ name: translate( 'Loading checkout' ), isLoading: checkoutRedesign.isLoading },
	];

	if ( shouldSetMigrationSticker ) {
		checkoutLoadingConditions.push( {
			name: translate( 'Setting introductory offer' ),
			isLoading: isStickerLoading,
		} );
	}

	const isCheckoutPageLoading: boolean = checkoutLoadingConditions.some(
		( condition ) => condition.isLoading
	);
	if ( isCheckoutPageLoading ) {
		debug( 'still loading because one of these is true', checkoutLoadingConditions );
	} else {
		debug( 'no longer loading' );
	}

	useRecordCheckoutLoaded( {
		isLoading: isCheckoutPageLoading,
		responseCart,
		storedCards,
		productAliasFromUrl,
		checkoutFlow,
		checkoutVariant: isSinglePage ? checkoutRedesignVariant : undefined,
		hasSite: isSiteCart,
	} );

	// A signup payment left unfinished, like at PayPal, isn't this checkout's.
	useEffect( () => {
		if ( ! isCheckoutPageLoading && ! isSignup ) {
			forgetSignupPurchase();
		}
		if ( ! isCheckoutPageLoading && ! previewSite ) {
			forgetClaimedPreview();
		}
	}, [ isCheckoutPageLoading, isSignup, previewSite ] );

	const onPageLoadError: CheckoutPageErrorCallback = useCallback(
		( errorType, error, errorData ) => {
			logStashLoadErrorEvent( errorType, error, errorData );
			function errorTypeToTracksEventName( type: string ): string {
				switch ( type ) {
					case 'page_load':
						return 'calypso_checkout_composite_page_load_error';
					case 'step_load':
						return 'calypso_checkout_composite_step_load_error';
					case 'submit_button_load':
						return 'calypso_checkout_composite_submit_button_load_error';
					case 'payment_method_load':
						return 'calypso_checkout_composite_payment_method_load_error';
					default:
						// These are important so we might as well use something that we'll
						// notice even if we don't recognize the event.
						return 'calypso_checkout_composite_page_load_error';
				}
			}
			recordTracksEvent( errorTypeToTracksEventName( errorType ), {
				error_message: convertErrorToString( error ),
				...errorData,
			} );
		},
		[]
	);

	// IMPORTANT NOTE: This will not be called for redirect payment methods like
	// PayPal. They will redirect directly to the post-checkout page decided by
	// `getThankYouUrl` after passing through the pending page.
	//
	// DO NOT PUT POST-CHECKOUT BEHAVIOR IN HERE! IT'S NOT WHAT YOU THINK!
	const onPaymentSubmittedAndProcessing = useCreatePaymentSubmittedAndProcessingCallback( {
		cartKey,
		siteId,
		createUserAndSiteBeforeTransaction,
		productAliasFromUrl,
		redirectTo,
		purchaseId,
		feature,
		isComingFromUpsell,
		siteSlug: postCheckoutSiteSlug,
		sitelessCheckoutType,
		connectAfterCheckout,
		adminUrl,
		fromSiteSlug,
		getCheckoutUrl,
		pendingPageOrigin,
		isGravatarDomain,
	} );

	const handleStepChanged = useCallback( ( { stepNumber }: { stepNumber: number | null } ) => {
		recordTracksEvent( 'calypso_checkout_composite_step_changed', {
			step: stepNumber,
		} );
	}, [] );

	const handlePaymentMethodChanged = useCallback( ( method: string ) => {
		logStashEvent( 'payment_method_select', { newMethodId: String( method ) }, 'info' );
		// Need to convert to the slug format used in old checkout so events are comparable
		const rawPaymentMethodSlug = String( method );
		const legacyPaymentMethodSlug = translateCheckoutPaymentMethodToTracksPaymentMethod(
			rawPaymentMethodSlug as CheckoutPaymentMethodSlug
		);
		recordTracksEvent(
			'calypso_checkout_switch_to_' + legacyPaymentMethodSlug,
			getApplePayFlowProps( rawPaymentMethodSlug )
		);
	}, [] );

	// IMPORTANT NOTE: This will not be called for redirect payment methods like
	// PayPal. They will redirect directly to the post-checkout page decided by
	// `getThankYouUrl` after passing through the pending page.
	//
	// DO NOT PUT POST-CHECKOUT BEHAVIOR IN HERE! IT'S NOT WHAT YOU THINK!
	const handlePaymentSubmitted = useCallback(
		( args: PaymentEventCallbackArguments ) => {
			if ( isSignup ) {
				forgetCart();
				rememberSignupPurchase( { isNewUser: createUserAndSiteBeforeTransaction, isDomainSignup } );
			}
			if ( previewSite ) {
				rememberClaimedPreview( previewSite.blogId );
			}
			onPaymentSubmittedAndProcessing?.( args );
			recordTracksEvent( 'calypso_checkout_composite_step_complete', {
				step: 2,
				step_name: 'payment-method-step',
			} );
		},
		[
			previewSite,
			isSignup,
			isDomainSignup,
			forgetCart,
			createUserAndSiteBeforeTransaction,
			onPaymentSubmittedAndProcessing,
		]
	);

	const handlePaymentError = useCallback(
		( {
			transactionError,
			paymentMethodId,
		}: {
			transactionError: string | null;
			paymentMethodId: string | null | undefined;
		} ) => {
			const errorNoticeText = transactionError ? (
				<div dangerouslySetInnerHTML={ { __html: DOMPurify.sanitize( transactionError ) } } /> // eslint-disable-line react/no-danger -- The API response can contain anchor elements that we need to parse so they are rendered properly
			) : (
				translate( 'An error occurred during your purchase.' )
			);

			if ( getCheckoutRedesignIdeas( checkoutRedesignVariant ).hasPaymentErrorRecovery ) {
				paymentErrorStore.set( { message: transactionError, paymentMethodId } );
			} else {
				notices.showNotice( {
					id: 'checkout-payment-error',
					status: 'error',
					content: errorNoticeText,
				} );
			}

			recordTracksEvent( 'calypso_checkout_payment_error', {
				error_code: null,
				reason: String( transactionError ),
			} );
			recordTracksEvent( 'calypso_checkout_composite_payment_error', {
				error_code: null,
				payment_method:
					translateCheckoutPaymentMethodToWpcomPaymentMethod( paymentMethodId ?? '' ) || '',
				reason: String( transactionError ),
			} );
			recordTracksEvent( 'calypso_checkout_composite_stripe_transaction_error', {
				error_message: String( transactionError ),
			} );
		},
		[ notices, translate, checkoutRedesignVariant ]
	);

	const handlePaymentRedirect = useCallback( () => {
		if ( isSignup ) {
			rememberSignupPurchase( { isNewUser: createUserAndSiteBeforeTransaction, isDomainSignup } );
		}
		if ( previewSite ) {
			rememberClaimedPreview( previewSite.blogId );
		}
		notices.showNotice( {
			status: 'info',
			content: translate( 'Redirecting to payment partner…' ),
		} );
	}, [
		isSignup,
		isDomainSignup,
		previewSite,
		createUserAndSiteBeforeTransaction,
		notices,
		translate,
	] );

	const initiallySelectedPaymentMethodId = getInitiallySelectedPaymentMethodId(
		responseCart,
		paymentMethods
	);

	const stepContainerV2Context = useMemo(
		() => ( {
			flowName: '',
			stepName: '',
			recordTracksEvent: () => {},
			logo: null,
		} ),
		[]
	);

	return (
		<CheckoutHostProvider
			cartKey={ cartKey }
			siteId={ siteId }
			user={ user }
			sitelessCheckoutType={ sitelessCheckoutType }
			isGiftPurchase={ isGiftPurchase }
			isAgencyPurchase={ isAgencyPurchase }
			getCheckoutUrl={ getCheckoutUrl }
			pendingPageOrigin={ pendingPageOrigin }
			signupFlow={ signupFlow }
			canChangePlan={ canChangePlan }
			onLeave={ onLeave }
			logOut={ logOut }
			onQuantityChange={ onQuantityChange }
			notices={ notices }
		>
			<Step.StepContainerV2Provider value={ stepContainerV2Context }>
				{ /* Waits for the cart when the path depends on it: a later path change records a second view. */ }
				{ ( ! isRenewalBySubscriptionId || ! isInitialCartLoading ) && (
					<PageViewTracker
						path={ analyticsPath }
						title="Checkout"
						properties={ analyticsProps }
						options={ {
							useJetpackGoogleAnalytics: sitelessCheckoutType === 'jetpack' || isJetpackNotAtomic,
							useAkismetGoogleAnalytics: sitelessCheckoutType === 'akismet',
						} }
					/>
				) }
				<VGSCollectProvider>
					<CheckoutProvider
						onPaymentComplete={ handlePaymentSubmitted }
						onPaymentError={ handlePaymentError }
						onPaymentRedirect={ handlePaymentRedirect }
						onPageLoadError={ onPageLoadError }
						onPaymentMethodChanged={ handlePaymentMethodChanged }
						paymentMethods={ paymentMethods }
						paymentProcessors={ paymentProcessors }
						isLoading={ isCheckoutPageLoading }
						isValidating={ isCartPendingUpdate }
						theme={ shownVariant === 'control' ? theme : getCheckoutRedesignTheme( theme ) }
						selectFirstAvailablePaymentMethod
						initiallySelectedPaymentMethodId={ initiallySelectedPaymentMethodId }
					>
						<CheckoutRedesignIdeasContext.Provider
							value={ getCheckoutRedesignIdeas( shownVariant ) }
						>
							<CheckoutMainContent
								loadingHeader={
									<CheckoutLoadingPlaceholder
										checkoutLoadingConditions={ checkoutLoadingConditions }
									/>
								}
								onStepChanged={ handleStepChanged }
								onFormSubmittingChange={ onFormSubmittingChange }
								isRemovingProductFromCart={ isRemovingProductFromCart }
								areThereErrors={ areThereErrors }
								isWrongAccountRenewal={ isWrongAccountRenewal }
								isNonRenewableDomain={ isNonRenewableDomain }
								isInitialCartLoading={ isInitialCartLoading }
								hasNoDomainsToBuy={ hasNoDomainsToBuy }
								checkoutRedesignVariant={ shownVariant }
								addItemToCart={ addItemAndLog }
								changeSelection={ changeSelection }
								countriesList={ countriesList }
								createUserAndSiteBeforeTransaction={ createUserAndSiteBeforeTransaction }
								infoMessage={ <PrePurchaseNotices /> }
								isLoggedOutCart={ !! isLoggedOutCart }
								onPageLoadError={ onPageLoadError }
								paymentMethods={ paymentMethods }
								areStoredCardsFiltered={ areStoredCardsFiltered }
								isBusinessCardsFilterEmpty={ isBusinessCardsFilterEmpty }
								removeProductFromCart={ removeProductFromCartAndMaybeRedirect }
								showErrorMessageBriefly={ showErrorMessageBriefly }
								siteId={ updatedSiteId }
								siteUrl={ updatedSiteSlug }
								previewSite={ previewSite }
								previewDomain={ previewDomain }
							/>
						</CheckoutRedesignIdeasContext.Provider>
						{
							// Redirect modal is displayed mainly to all the agency partners who are purchasing Jetpack plans
							<JetpackProRedirectModal
								redirectTo={ redirectTo }
								productSourceFromUrl={ productSourceFromUrl }
							/>
						}
					</CheckoutProvider>
				</VGSCollectProvider>
			</Step.StepContainerV2Provider>
		</CheckoutHostProvider>
	);
}

function getAnalyticsPath(
	purchaseId: number | string | undefined,
	product: string | undefined,
	selectedSiteSlug: string | undefined,
	selectedFeature: string | undefined,
	plan: string | undefined,
	sitelessCheckoutType: SitelessCheckoutType,
	checkoutFlow: string
): { analyticsPath: string; analyticsProps: Record< string, string > } {
	debug( 'getAnalyticsPath', {
		purchaseId,
		product,
		selectedSiteSlug,
		selectedFeature,
		plan,
		sitelessCheckoutType,
		checkoutFlow,
	} );
	let analyticsPath;
	let analyticsProps = {};

	if ( purchaseId && product ) {
		analyticsPath = '/checkout/:product/renew/:purchase_id/:site';
		analyticsProps = { product, purchase_id: purchaseId, site: selectedSiteSlug };
	} else if ( selectedFeature && plan ) {
		analyticsPath = '/checkout/features/:feature/:site/:plan';
		analyticsProps = { feature: selectedFeature, plan, site: selectedSiteSlug };
	} else if ( selectedFeature && ! plan ) {
		analyticsPath = '/checkout/features/:feature/:site';
		analyticsProps = { feature: selectedFeature, site: selectedSiteSlug };
	} else if ( product && selectedSiteSlug && ! purchaseId ) {
		analyticsPath = '/checkout/:site/:product';
		analyticsProps = { product, site: selectedSiteSlug, checkout_flow: checkoutFlow };
	} else if ( selectedSiteSlug ) {
		analyticsPath = '/checkout/:site';
		analyticsProps = { site: selectedSiteSlug };
	} else if ( product && ! selectedSiteSlug ) {
		analyticsPath = '/checkout/:product';
		analyticsProps = { product, checkout_flow: checkoutFlow };
	} else {
		analyticsPath = '/checkout/no-site';
	}

	if ( sitelessCheckoutType === 'jetpack' ) {
		analyticsPath = analyticsPath.replace( 'checkout', 'checkout/jetpack' );
	}

	if ( sitelessCheckoutType === 'akismet' ) {
		analyticsPath = analyticsPath.replace( 'checkout', 'checkout/akismet' );
	}

	return { analyticsPath, analyticsProps };
}

function getInitiallySelectedPaymentMethodId(
	responseCart: ResponseCart,
	paymentMethods: PaymentMethod[]
): string | undefined {
	const firstRenewalWithPaymentMethod = responseCart.products.find( ( product ) =>
		Boolean( product.stored_details_id )
	);
	if ( ! firstRenewalWithPaymentMethod ) {
		return undefined;
	}
	// Check for existing card first
	let matchingCheckoutPaymentMethod = paymentMethods.find(
		( method ) =>
			method.id === `${ existingCardPrefix }${ firstRenewalWithPaymentMethod.stored_details_id }`
	);
	if ( matchingCheckoutPaymentMethod ) {
		return matchingCheckoutPaymentMethod.id;
	}
	// Check for existing PayPal PPCP
	matchingCheckoutPaymentMethod = paymentMethods.find(
		( method ) =>
			method.id ===
			`${ existingPayPalPPCPPrefix }${ firstRenewalWithPaymentMethod.stored_details_id }`
	);
	if ( matchingCheckoutPaymentMethod ) {
		return matchingCheckoutPaymentMethod.id;
	}
	return undefined;
}
