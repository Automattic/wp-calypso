import config from '@automattic/calypso-config';
import { hasDomainSignupProducts } from 'calypso/lib/domain-signup-cart';
import { getSignupPlan, hasSignupProducts } from './signup-plans';
import type { CartKey, ResponseCart, SitelessCheckoutType } from '@automattic/shopping-cart';

export const CHECKOUT_REDESIGN_FLAG = 'checkout/redesign-2026';

/** Turns on single-page signup's preview. Separate from `CHECKOUT_REDESIGN_FLAG`. */
export const SINGLE_PAGE_SIGNUP_FLAG = 'checkout/single-page-signup';

/** Turns on single-page signup for domains without a plan. Separate from both. */
export const DOMAIN_SIGNUP_FLAG = 'checkout/single-page-signup-domains';

/**
 * QA only, never production: with `?checkout_redesign_qa=1` beside a preview
 * arm, gifts and renewals get that arm too, so their designs can be checked.
 * Live traffic keeps them on control.
 */
export const CHECKOUT_REDESIGN_QA_FLAG = 'checkout/redesign-2026-qa';
export const CHECKOUT_REDESIGN_QA_QUERY_ARG = 'checkout_redesign_qa';

/** Gifts and renewals previewed in an arm (see `CHECKOUT_REDESIGN_QA_FLAG`). */
export function canPreviewGiftsAndRenewals( search: string ): boolean {
	const variant = getRequestedCheckoutRedesignVariant( search );
	return (
		variant !== null &&
		! getCheckoutRedesignIdeas( variant ).isSignup &&
		config.isEnabled( CHECKOUT_REDESIGN_QA_FLAG ) &&
		new URLSearchParams( search ).get( CHECKOUT_REDESIGN_QA_QUERY_ARG ) === '1'
	);
}

/**
 * Previews an arm outside production, without asking ExPlat (so it never
 * counts in the experiment): `?checkout_redesign=v1` (Faster to pay),
 * `?checkout_redesign=v2` (Price clarity), `?checkout_redesign=control`, or
 * `?checkout_redesign=signup` (Single-page signup, which isn't in the experiment).
 */
export const CHECKOUT_REDESIGN_QUERY_ARG = 'checkout_redesign';

export type CheckoutRedesignVariant =
	| 'control'
	| 'faster_to_pay'
	| 'price_clarity'
	| 'single_page_signup'
	| 'single_page_signup_domains';

/**
 * The arms, named as the ExPlat experiment's variations. Single-page signup
 * stays off this list: it's previewed on its own and never assigned.
 */
export const CHECKOUT_REDESIGN_VARIANTS: readonly CheckoutRedesignVariant[] = [
	'control',
	'faster_to_pay',
	'price_clarity',
];

const VARIANTS_BY_QUERY_VALUE: Record< string, CheckoutRedesignVariant > = {
	control: 'control',
	v1: 'faster_to_pay',
	v2: 'price_clarity',
};

export function canPreviewSignup() {
	return config.isEnabled( SINGLE_PAGE_SIGNUP_FLAG );
}

/** Whether the flag an arm needs is on. Without a preview, it's the experiment's. */
export function isVariantFlagOn( variant?: CheckoutRedesignVariant ) {
	switch ( variant ) {
		case 'single_page_signup':
			return canPreviewSignup();
		case 'single_page_signup_domains':
			return config.isEnabled( DOMAIN_SIGNUP_FLAG );
		default:
			return config.isEnabled( CHECKOUT_REDESIGN_FLAG );
	}
}

/**
 * Signup has its own flag. The experiment flag governs the other previews.
 */
export function getRequestedCheckoutRedesignVariant(
	search: string
): CheckoutRedesignVariant | null {
	const params = new URLSearchParams( search );
	const values = params.getAll( CHECKOUT_REDESIGN_QUERY_ARG );
	const value = values[ 0 ];
	if ( value === 'signup' ) {
		const variant =
			params.get( 'isDomainOnly' ) === '1' ? 'single_page_signup_domains' : 'single_page_signup';
		return values.length === 1 && isVariantFlagOn( variant ) ? variant : null;
	}
	if ( ! config.isEnabled( CHECKOUT_REDESIGN_FLAG ) || config( 'env_id' ) === 'production' ) {
		return null;
	}
	return Object.hasOwn( VARIANTS_BY_QUERY_VALUE, value ) ? VARIANTS_BY_QUERY_VALUE[ value ] : null;
}

/** A preview the host read from its URL (see `getCheckoutRedesignPreview`). */
export interface CheckoutRedesignPreview {
	variant: CheckoutRedesignVariant;
	/** Gifts and renewals get the arm too (QA only, see `CHECKOUT_REDESIGN_QA_FLAG`). */
	includeGiftsAndRenewals: boolean;
}

/**
 * For the page hosting checkout: the preview its URL asks for, or null.
 * Checkout itself doesn't read the URL; the host passes this to `CheckoutMain`.
 */
export function getCheckoutRedesignPreview( search: string ): CheckoutRedesignPreview | null {
	const variant = getRequestedCheckoutRedesignVariant( search );
	if ( ! variant ) {
		return null;
	}
	return { variant, includeGiftsAndRenewals: canPreviewGiftsAndRenewals( search ) };
}

/** Whether the cart is for a site the buyer already has, as opposed to one the purchase makes. */
export function isExistingSiteCart( {
	cartKey,
	sitelessCheckoutType,
}: {
	cartKey?: CartKey;
	sitelessCheckoutType?: SitelessCheckoutType;
} ): boolean {
	return typeof cartKey === 'number' && ! sitelessCheckoutType;
}

type SignupRequest = {
	preview: CheckoutRedesignPreview | null;
	cartKey: CartKey;
	sitelessCheckoutType?: SitelessCheckoutType;
	productAlias?: string;
	purchaseId?: number | string;
	isGiftPurchase?: boolean;
	isJetpackNotAtomic: boolean;
	isGravatarDomain: boolean;
	isWooMobileApp: boolean;
	signupFlowName?: string | null;
	/** Whether checkout is in onboarding's layout (StepContainerV2), which signup has no styles for. */
	isStepContainerV2?: boolean;
};

/** What every kind of signup needs, whatever the cart is for. */
function isNewPurchase( request: SignupRequest ) {
	return (
		! request.purchaseId &&
		! request.isGiftPurchase &&
		! request.isJetpackNotAtomic &&
		! request.isGravatarDomain &&
		! request.isWooMobileApp
	);
}

// Cart preparation runs before the server can confirm the contents of the cart,
// so these two go by the request alone.
export function isRequestedDomainSignup( request: SignupRequest ): boolean {
	return (
		request.preview?.variant === 'single_page_signup_domains' &&
		isVariantFlagOn( 'single_page_signup_domains' ) &&
		request.sitelessCheckoutType === 'domainonly' &&
		typeof request.cartKey !== 'number' &&
		! request.productAlias &&
		isNewPurchase( request ) &&
		( ! request.signupFlowName || request.signupFlowName === 'domain' )
	);
}

// The plan is for no site, signed in or out, or for a site the buyer has.
export function getRequestedSignupPlan( request: SignupRequest ) {
	if ( request.preview?.variant !== 'single_page_signup' || ! canPreviewSignup() ) {
		return undefined;
	}
	const isNoSiteCart =
		request.sitelessCheckoutType === 'unified' && typeof request.cartKey !== 'number';
	const isSiteCart = isExistingSiteCart( request ) && ! request.isStepContainerV2;
	if ( ! ( isNoSiteCart || isSiteCart ) || request.signupFlowName || ! isNewPurchase( request ) ) {
		return undefined;
	}
	return getSignupPlan( request.productAlias );
}

/** ExPlat's variation name as an arm. Anything else, no assignment included, is control. */
export function toCheckoutRedesignVariant(
	variationName: string | null | undefined
): CheckoutRedesignVariant {
	return CHECKOUT_REDESIGN_VARIANTS.find( ( name ) => name === variationName ) ?? 'control';
}

/**
 * The redesign covers WordPress.com checkout, in the classic layout and in
 * onboarding's (StepContainerV2). Other brands, gifts, renewals, the
 * WooCommerce app (which hides removing and changing items), the copy-site and
 * onboarding-pm flows, and carts whose
 * items today's checkout shows together (a domain bundle, merged identical
 * items) keep today's checkout.
 *
 * Single-page signup covers the plan checkout without a site (`unified`),
 * signed in or out, which the experiment leaves out, and a plan for a site the
 * buyer has. Both only by its own preview, never by the experiment.
 */
export function isEligibleForCheckoutRedesign( {
	responseCart,
	cartKey,
	sitelessCheckoutType,
	isJetpackNotAtomic,
	isGravatarDomain,
	isWooMobileApp = false,
	signupFlowName,
	includeGiftsAndRenewals = false,
	previewVariant = null,
}: {
	responseCart: ResponseCart;
	/** Only single-page signup needs it, to tell a site's cart. */
	cartKey?: CartKey;
	sitelessCheckoutType?: SitelessCheckoutType;
	isJetpackNotAtomic: boolean;
	isGravatarDomain: boolean;
	isWooMobileApp?: boolean;
	/** The flow that sent the shopper, from the host. */
	signupFlowName?: string | null;
	/** QA previews only (`canPreviewGiftsAndRenewals`): lifts just the gift and renewal rule. */
	includeGiftsAndRenewals?: boolean;
	/** The arm a preview asks for, from the host. */
	previewVariant?: CheckoutRedesignVariant | null;
} ): boolean {
	if ( isJetpackNotAtomic || isGravatarDomain || isWooMobileApp ) {
		return false;
	}
	// Flows whose rules today's line items carry: copying a site keeps its
	// plan in the cart, and onboarding-pm offers no monthly plan with a domain.
	if ( signupFlowName === 'copy-site' || signupFlowName === 'onboarding-pm' ) {
		return false;
	}
	if ( previewVariant === 'single_page_signup_domains' ) {
		// `isRequestedDomainSignup` has already settled everything but the cart.
		if ( ! hasDomainSignupProducts( responseCart.products ) ) {
			return false;
		}
	} else if ( previewVariant === 'single_page_signup' ) {
		if (
			( sitelessCheckoutType !== 'unified' &&
				! isExistingSiteCart( { cartKey, sitelessCheckoutType } ) ) ||
			signupFlowName ||
			! hasSignupProducts( responseCart.products ) ||
			responseCart.products.some( ( product ) => product.is_gift_purchase )
		) {
			return false;
		}
	} else if ( sitelessCheckoutType && sitelessCheckoutType !== 'domainonly' ) {
		return false;
	}
	// As `groupBundleLineItems` and `mergeIdenticalLineItems` group them.
	const bundleIds = responseCart.products.map(
		( product ) => product.extra?.domain_bundle_group_id
	);
	const hasBundle = bundleIds.some( ( id, index ) => !! id && bundleIds.indexOf( id ) !== index );
	const mergeable = responseCart.products.filter(
		( product ) => product.extra?.mergeIdenticalItems
	);
	if ( hasBundle || mergeable.length > 1 ) {
		return false;
	}
	if (
		includeGiftsAndRenewals &&
		! getCheckoutRedesignIdeas( previewVariant ?? 'control' ).isSignup
	) {
		return true;
	}
	if ( responseCart.is_gift_purchase ) {
		return false;
	}
	return ! responseCart.products.some( ( product ) => product.is_renewal );
}

const CLASS_NAMES: Record< CheckoutRedesignVariant, string | undefined > = {
	control: undefined,
	faster_to_pay: 'checkout-redesign is-faster-to-pay',
	price_clarity: 'checkout-redesign is-price-clarity',
	// Variant 1's styles, with its own on top (single-page-signup.scss).
	single_page_signup: 'checkout-redesign is-faster-to-pay is-single-page-signup',
	single_page_signup_domains:
		'checkout-redesign is-faster-to-pay is-single-page-signup is-domain-signup',
};

/**
 * The classes style.scss is scoped to. Control gets none, so its markup is
 * unchanged.
 */
export function getCheckoutRedesignClassName( variant: CheckoutRedesignVariant ) {
	return CLASS_NAMES[ variant ];
}

export interface CheckoutRedesignIdeas {
	/** Contact details and payment open together, with no Continue step. */
	isOnePage: boolean;
	/** The card form has no name field; the name comes from the contact details or the account. */
	shouldHideCardholderName: boolean;
	/** Apple Pay and Google Pay as buttons above the payment methods. */
	/** A failed payment is explained in the payment step, with other ways to pay. */
	hasPaymentErrorRecovery: boolean;
	/** The cart as cards in the summary, in place of the order review. */
	hasCartCards: boolean;
	/** The payment methods as tiles in a row, with the chosen one's fields underneath. */
	hasPaymentTabs: boolean;
	/** Pay at the end of the form, under the payment method, on every screen size. */
	hasPayInForm: boolean;
	/** "Have a coupon?" under the summary's totals. */
	hasCouponInSummary: boolean;
	/** Pay says the amount: "Pay €49.84 now". */
	hasTotalOnPay: boolean;
	/** The design's wording for the contact heading and its line. */
	hasRedesignCopy: boolean;
	/** On wide screens, a bar at the window's foot with Due today while the totals are out of view. */
	hasPinnedTotals: boolean;
	/** On phones, a collapsed order summary with the total under the page title. */
	hasPhoneSummaryCard: boolean;
	/** On phones, the domain search opens in a sheet. */
	hasDomainSearchSheet: boolean;
	/** On phones, the payment methods are one list of radios, the chosen one's fields inside it. */
	hasPaymentList: boolean;
	/** The order, contact details and payment one screen at a time, under a tracker of the three steps. */
	hasStepScreens: boolean;
	/** The summary lists each item as a short row, then the totals and the step's button. */
	hasSummaryRows: boolean;
	/**
	 * Single-page signup's layout. Buying creates the account, and with a plan the site: the legal
	 * line says so, and a domain can be picked before there's a site. Not when the cart is for a
	 * site the buyer has (`isExistingSiteCart`).
	 */
	isSignup: boolean;
	/** Signup for domains alone: no plan to show, and no site to set up. */
	isDomainSignup: boolean;
}

const EXPERIMENT_IDEAS = {
	control: {
		isOnePage: false,
		shouldHideCardholderName: false,
		hasPaymentErrorRecovery: false,
		hasCartCards: false,
		hasPaymentTabs: false,
		hasPayInForm: false,
		hasCouponInSummary: false,
		hasTotalOnPay: false,
		hasRedesignCopy: false,
		hasPinnedTotals: false,
		hasPhoneSummaryCard: false,
		hasDomainSearchSheet: false,
		hasPaymentList: false,
		hasStepScreens: false,
		hasSummaryRows: false,
		isSignup: false,
		isDomainSignup: false,
	},
	faster_to_pay: {
		isOnePage: true,
		shouldHideCardholderName: true,
		hasPaymentErrorRecovery: true,
		hasCartCards: true,
		hasPaymentTabs: true,
		hasPayInForm: true,
		hasCouponInSummary: true,
		hasTotalOnPay: true,
		hasRedesignCopy: true,
		hasPinnedTotals: true,
		hasPhoneSummaryCard: true,
		hasDomainSearchSheet: true,
		hasPaymentList: true,
		hasStepScreens: false,
		hasSummaryRows: false,
		isSignup: false,
		isDomainSignup: false,
	},
	price_clarity: {
		isOnePage: false,
		shouldHideCardholderName: true,
		hasPaymentErrorRecovery: true,
		hasCartCards: true,
		hasPaymentTabs: true,
		hasPayInForm: false,
		hasCouponInSummary: true,
		hasTotalOnPay: true,
		hasRedesignCopy: true,
		hasPinnedTotals: false,
		hasPhoneSummaryCard: false,
		hasDomainSearchSheet: true,
		hasPaymentList: true,
		hasStepScreens: true,
		hasSummaryRows: true,
		isSignup: false,
		isDomainSignup: false,
	},
};

const SIGNUP_IDEAS = {
	...EXPERIMENT_IDEAS.faster_to_pay,
	hasSummaryRows: true,
	// Pay is there in its place, with the total on it.
	hasPinnedTotals: false,
	isSignup: true,
};

const IDEAS: Record< CheckoutRedesignVariant, CheckoutRedesignIdeas > = {
	...EXPERIMENT_IDEAS,
	// Variant 1 with the cart on the left. What it changes goes here, behind an
	// idea, so the experiment's arms stay as they are.
	single_page_signup: SIGNUP_IDEAS,
	single_page_signup_domains: {
		...SIGNUP_IDEAS,
		isDomainSignup: true,
	},
};

/**
 * What each arm changes in checkout's behaviour, as opposed to its styling.
 */
export function getCheckoutRedesignIdeas( variant: CheckoutRedesignVariant ) {
	return IDEAS[ variant ];
}
