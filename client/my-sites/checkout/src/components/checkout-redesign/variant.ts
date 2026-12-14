import config from '@automattic/calypso-config';
import type { ResponseCart, SitelessCheckoutType } from '@automattic/shopping-cart';

export const CHECKOUT_REDESIGN_FLAG = 'checkout/redesign-2026';

/**
 * QA only, never production: with `?checkout_redesign_qa=1` beside a preview
 * arm, gifts and renewals get that arm too, so their designs can be checked.
 * Live traffic keeps them on control.
 */
export const CHECKOUT_REDESIGN_QA_FLAG = 'checkout/redesign-2026-qa';
export const CHECKOUT_REDESIGN_QA_QUERY_ARG = 'checkout_redesign_qa';

/** Gifts and renewals previewed in an arm (see `CHECKOUT_REDESIGN_QA_FLAG`). */
export function canPreviewGiftsAndRenewals( search: string ): boolean {
	return (
		config.isEnabled( CHECKOUT_REDESIGN_QA_FLAG ) &&
		new URLSearchParams( search ).get( CHECKOUT_REDESIGN_QA_QUERY_ARG ) === '1' &&
		getRequestedCheckoutRedesignVariant( search ) !== null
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
	'control' | 'faster_to_pay' | 'price_clarity' | 'single_page_signup';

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
	signup: 'single_page_signup',
};

/**
 * The arm a preview asks for, or null when there's none, the flag is off, or
 * this is production (where only ExPlat picks the arm).
 */
export function getRequestedCheckoutRedesignVariant(
	search: string
): CheckoutRedesignVariant | null {
	if ( ! config.isEnabled( CHECKOUT_REDESIGN_FLAG ) || config( 'env_id' ) === 'production' ) {
		return null;
	}
	const value = new URLSearchParams( search ).get( CHECKOUT_REDESIGN_QUERY_ARG ) ?? '';
	return VARIANTS_BY_QUERY_VALUE[ value ] ?? null;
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

/** ExPlat's variation name as an arm. Anything else, no assignment included, is control. */
export function toCheckoutRedesignVariant(
	variationName: string | null | undefined
): CheckoutRedesignVariant {
	return CHECKOUT_REDESIGN_VARIANTS.find( ( name ) => name === variationName ) ?? 'control';
}

/**
 * The redesign covers WordPress.com checkout in the classic layout only. Other
 * brands, gifts, renewals, the onboarding (StepContainerV2) layout, the
 * WooCommerce app (which hides removing and changing items), the copy-site and
 * onboarding-pm flows, and carts whose
 * items today's checkout shows together (a domain bundle, merged identical
 * items) keep today's checkout.
 *
 * Single-page signup is the reverse on one point: it covers the logged-out plan
 * checkout (`unified`), which the experiment leaves out, and nothing else.
 */
export function isEligibleForCheckoutRedesign( {
	responseCart,
	sitelessCheckoutType,
	isJetpackNotAtomic,
	isGravatarDomain,
	isStepContainerV2,
	isWooMobileApp = false,
	signupFlowName,
	includeGiftsAndRenewals = false,
	previewVariant = null,
}: {
	responseCart: ResponseCart;
	sitelessCheckoutType?: SitelessCheckoutType;
	isJetpackNotAtomic: boolean;
	isGravatarDomain: boolean;
	isStepContainerV2: boolean;
	isWooMobileApp?: boolean;
	/** The flow that sent the shopper, from the host. */
	signupFlowName?: string | null;
	/** QA previews only (`canPreviewGiftsAndRenewals`): lifts just the gift and renewal rule. */
	includeGiftsAndRenewals?: boolean;
	/** The arm a preview asks for, from the host. */
	previewVariant?: CheckoutRedesignVariant | null;
} ): boolean {
	if ( isStepContainerV2 || isJetpackNotAtomic || isGravatarDomain || isWooMobileApp ) {
		return false;
	}
	// Flows whose rules today's line items carry: copying a site keeps its
	// plan in the cart, and onboarding-pm offers no monthly plan with a domain.
	if ( signupFlowName === 'copy-site' || signupFlowName === 'onboarding-pm' ) {
		return false;
	}
	if ( previewVariant === 'single_page_signup' ) {
		if ( sitelessCheckoutType !== 'unified' ) {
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
	if ( includeGiftsAndRenewals ) {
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
	/** On wide screens, the cart cards above the form instead of in the summary. */
	hasCardsInForm: boolean;
	/** On wide screens, the plan is changed and removed in the summary, and the cards above the form leave it out. */
	hasPlanInSummary: boolean;
	/** On wide screens, Pay and the lines under it end the summary, and Pay is always in view. */
	hasPayInSummary: boolean;
	/** The plan's terms as the domains' menu, with the saving beside it, in place of a list of radios. */
	hasPlanTermMenu: boolean;
	/** On every screen size, every way to pay is a row in one list of radios: saved cards too, with Edit and Remove. */
	hasOnePaymentList: boolean;
	/** A yearly plan opens at three years, and a domain is added for as long as the plan, two years at least. */
	hasLongerTermDefaults: boolean;
	/** Under the plan's term, what it includes with what each is worth on its own, and their total as "You save". */
	hasPlanExtras: boolean;
	/** Buying creates the account and the site: the legal line says so, and a domain can be picked before there's a site. */
	isSignup: boolean;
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
		hasCardsInForm: false,
		hasPlanInSummary: false,
		hasPayInSummary: false,
		hasPlanTermMenu: false,
		hasOnePaymentList: false,
		hasLongerTermDefaults: false,
		hasPlanExtras: false,
		isSignup: false,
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
		hasCardsInForm: false,
		hasPlanInSummary: false,
		hasPayInSummary: false,
		hasPlanTermMenu: false,
		hasOnePaymentList: false,
		hasLongerTermDefaults: false,
		hasPlanExtras: false,
		isSignup: false,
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
		hasCardsInForm: false,
		hasPlanInSummary: false,
		hasPayInSummary: false,
		hasPlanTermMenu: false,
		hasOnePaymentList: false,
		hasLongerTermDefaults: false,
		hasPlanExtras: false,
		isSignup: false,
	},
};

const IDEAS: Record< CheckoutRedesignVariant, CheckoutRedesignIdeas > = {
	...EXPERIMENT_IDEAS,
	// Variant 1 with the cart on the left. What it changes goes here, behind an
	// idea, so the experiment's arms stay as they are.
	single_page_signup: {
		...EXPERIMENT_IDEAS.faster_to_pay,
		hasSummaryRows: true,
		hasCardsInForm: true,
		hasPlanInSummary: true,
		hasPayInSummary: true,
		// Pay is there in its place, with the total on it.
		hasPinnedTotals: false,
		hasPlanTermMenu: true,
		hasOnePaymentList: true,
		hasLongerTermDefaults: true,
		hasPlanExtras: true,
		isSignup: true,
	},
};

/**
 * What each arm changes in checkout's behaviour, as opposed to its styling.
 */
export function getCheckoutRedesignIdeas( variant: CheckoutRedesignVariant ) {
	return IDEAS[ variant ];
}
