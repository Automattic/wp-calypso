import {
	AI_CREDITS_PRODUCTS,
	AkismetPlans,
	DomainProductSlugs,
	JetpackPlans,
	GoogleWorkspaceSlugs,
	JetpackSearchProducts,
	PRODUCT_1GB_SPACE,
	SubscriptionBillPeriod,
	TitanMailSlugs,
	WPCOM_DIFM_LITE,
	OFFSITE_REDIRECT,
} from '@automattic/api-core';
import { formatCurrency, formatNumber } from '@automattic/number-formatters';
import { __, sprintf } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';
import { isAfter, parseISO, startOfDay } from 'date-fns';
import { getAiCreditsTitle } from './ai-credits';
import { isAkismetPro500Plan } from './akismet';
import { isWithinLast, isWithinNext, getDateFromCreditCardExpiry } from './datetime';
import { isGSuiteProductSlug } from './gsuite';
import { redirectToDashboardLink, wpcomLink } from './link';
import { getPurchaseSettingsRedirectBase } from './site-url';
import type { MonetizeSubscription, Product, Purchase } from '@automattic/api-core';

export const CANCEL_FLOW_TYPE = {
	REMOVE: 'remove',
	CANCEL_WITH_REFUND: 'cancel_with_refund',

	// When users effectively cancelling the auto-renewal by
	// cancelling a subscription out of the refund window
	CANCEL_AUTORENEW: 'cancel_autorenew',
} as const;
export type CancelFlowType = ( typeof CANCEL_FLOW_TYPE )[ keyof typeof CANCEL_FLOW_TYPE ];

/**
 * Once expiration is this close, a subscription that will not renew itself is a
 * problem worth raising rather than a date still comfortably far off.
 */
export const EXPIRY_WARNING_DAYS = 60;

/**
 * Once expiration is this close, losing the subscription is the most likely
 * outcome rather than a distant possibility.
 */
export const EXPIRY_ERROR_DAYS = 7;

/**
 * Returns true if the purchase is auto-renewing and not yet expired.
 */
export function isRenewingBeforeExpiration( purchase: Purchase ): boolean {
	return [ 'active', 'auto-renewing' ].includes( purchase.expiry_status );
}

/**
 * Returns true if the purchase is still active but will lapse unless renewed,
 * because it is not set to auto-renew. Covers an `expiry_status` of either
 * `manual-renew` (not auto-renewing, with the expiry date not yet imminent) or
 * `expiring` (not auto-renewing and expiring soon — the "needs attention"
 * state).
 *
 * Note this describes a purchase that has not yet passed its expiry date — once
 * the expiry date passes without renewal the status becomes `expired` (see
 * {@link isExpiredAndInGracePeriod} and {@link isRemoved}).
 */
export function isExpiring( purchase: Purchase ) {
	return [ 'manual-renew', 'expiring' ].includes( purchase.expiry_status );
}

/**
 * Returns true if the purchase has passed its expiration date but is still
 * active — this covers the post-expiry grace period during which a
 * subscription can still be renewed before being fully removed.
 *
 * If you also want to know whether the purchase could still have upcoming
 * AUTO-RENEW attempts (which can occur even during the grace period), see
 * {@link mightStillAutoRenew} or {@link isExpiredWithNoAutoRenewAttemptsLeft}.
 *
 * Note that during the grace period, the `purchase.renew_date` property may be
 * empty even for subscriptions that auto-renew (this happens once the final
 * auto-renewal attempt has passed), but regardless of whether it's empty, the
 * focus of the user interface during this phase should not be on showing
 * scheduled auto-renewal dates (which aren't very likely to succeed at this
 * point anyway) but rather on encouraging the customer to manually renew.
 */
export function isExpiredAndInGracePeriod( purchase: Purchase ): boolean {
	return 'expired' === purchase.expiry_status && 'active' === purchase.subscription_status;
}

/**
 * Returns true if the purchase's subscription is no longer active (removed).
 */
export function isRemoved( purchase: Purchase ): boolean {
	return 'active' !== purchase.subscription_status;
}

/**
 * Returns true if any purchase still needs to be canceled before the account can be closed.
 */
export function hasCancelablePurchases( purchases: Purchase[] ): boolean {
	return purchases.some( ( purchase ) => {
		// Skip only fully-removed purchases. An expired-but-still-active purchase
		// (in its grace period) can still be renewed, so it should require action
		// before the account is deleted.
		if ( isRemoved( purchase ) ) {
			return false;
		}
		if ( purchase.product_slug === 'premium_theme' && ! purchase.is_refundable ) {
			return false;
		}
		return Boolean( purchase.is_cancelable );
	} );
}

/**
 * Returns true if any newsletter subscription still needs to be canceled before the account can be closed.
 */
export function hasRenewableMonetizeSubscriptions(
	subscriptions: MonetizeSubscription[]
): boolean {
	return subscriptions.some(
		( subscription ) => subscription.status === 'active' && Boolean( subscription.is_renewable )
	);
}

/**
 * Returns true if the customer can refund, cancel or remove this purchase themselves.
 *
 * Defaults to true when the field is missing, so a server that predates it keeps
 * today's behavior instead of locking every purchase.
 */
export function isManageableByUser( purchase: Purchase ): boolean {
	return purchase.is_manageable_by_user !== false;
}

/**
 * Convenience check for "expired in any way" — either still active but past the
 * expiration date (grace period), or fully removed.
 */
export function isExpiredOrRemoved( purchase: Purchase ): boolean {
	return isExpiredAndInGracePeriod( purchase ) || isRemoved( purchase );
}

/**
 * Returns true if the purchase may still auto-renew — i.e. a charge will
 * actually be attempted: the subscription is active, auto-renew is enabled, a
 * rechargeable payment method is attached, and it is not past its final
 * auto-renewal attempt date.
 *
 * This is the "will be billed" signal and is a superset of the renewing
 * `expiry_status` values (`active`/`auto-renewing` already require a chargeable
 * payment method on the backend), so it holds for both not-yet-expired
 * auto-renewing purchases and grace-period purchases that may still recover.
 * "Might" is intentional: the underlying dates are day-granular and a charge can
 * still fail.
 */
export function mightStillAutoRenew( purchase: Purchase ): boolean {
	return purchase.might_still_auto_renew;
}

/**
 * Returns true if the purchase has passed its expiry date (and is still in its
 * grace period, not removed) with no remaining auto-renewal attempts on the
 * schedule. This is the "expired and the auto-renew schedule is exhausted"
 * state, independent of whether auto-renew is currently enabled or a payment
 * method is attached.
 *
 * If this returns false, then there is still hope -- even if the purchase has
 * auto-renew turned off or doesn't have a chargeable payment method attached,
 * those are things which can be fixed and still end up with a successful
 * auto-renewal in the end. Therefore, this is useful to check when deciding
 * whether to allow the customer to do things like add a payment method or
 * enable auto-renew on an already-expired subscription.
 */
export function isExpiredWithNoAutoRenewAttemptsLeft( purchase: Purchase ): boolean {
	return isExpiredAndInGracePeriod( purchase ) && purchase.is_past_last_auto_renew_attempt_date;
}

export function isRetryingFailedRenewal( purchase: Purchase ): boolean {
	return purchase.is_past_first_auto_renew_attempt_date && mightStillAutoRenew( purchase );
}

export function isIncludedWithPlan( purchase: Purchase ) {
	return 'included' === purchase.expiry_status;
}

export function isOneTimePurchase( purchase: Purchase ) {
	return 'one-time-purchase' === purchase.expiry_status;
}

// AKISMET_ENTERPRISE_YEARLY has a $0 plan for nonprofits, so we need to check the amount
// to determine if it's free or not.
export function isAkismetFreeProduct( product: Purchase ): boolean {
	return (
		AkismetPlans.PRODUCT_AKISMET_FREE === product.product_slug ||
		( AkismetPlans.PRODUCT_AKISMET_ENTERPRISE_YEARLY === product.product_slug &&
			product.amount === 0 )
	);
}

export function isAkismetProduct( product: Purchase ): boolean {
	return Object.values( AkismetPlans ).includes(
		product.product_slug as ( typeof AkismetPlans )[ keyof typeof AkismetPlans ]
	);
}

/**
 * Determines if this is a recent monthly purchase (bought within the past week).
 *
 * This is often used to ensure that notices about purchases which expire
 * "soon" are not displayed with error styling to a user who just purchased a
 * monthly subscription (which by definition will expire relatively soon).
 */
export function isRecentMonthlyPurchase( purchase: Purchase ): boolean {
	return Boolean(
		purchase.subscribed_date &&
		isWithinLast( new Date( purchase.subscribed_date ), 7, 'days' ) &&
		purchase.bill_period_days === SubscriptionBillPeriod.PLAN_MONTHLY_PERIOD
	);
}

/**
 * Returns true for purchases that are expired or expiring/renewing soon.
 *
 * The latter is defined as within one month of expiration for monthly
 * subscriptions (i.e., one billing period) and within three months of
 * expiration for everything else.
 */
export function isCloseToExpiration( purchase: Purchase ): boolean {
	if ( ! purchase.expiry_date ) {
		return false;
	}
	const threshold =
		purchase.bill_period_days === SubscriptionBillPeriod.PLAN_MONTHLY_PERIOD
			? SubscriptionBillPeriod.PLAN_MONTHLY_PERIOD
			: SubscriptionBillPeriod.PLAN_MONTHLY_PERIOD * 3;
	return isWithinNext( new Date( purchase.expiry_date ), threshold, 'days' );
}

// An early renewal pushes expiry_date past the trial's end_date while
// is_within_period remains true; comparing the two dates catches that.
// Both are day-granular UTC from the same backend arithmetic, so they
// compare exactly for an un-renewed trial.
export function isFreeTrialEndingOnExpiryDate( purchase: Purchase ): boolean {
	const offer = purchase.introductory_offer;
	if ( ! offer?.is_within_period || offer.cost_per_interval !== 0 ) {
		return false;
	}
	if ( ! purchase.expiry_date || ! offer.end_date ) {
		return false;
	}
	return ! isAfter( parseISO( purchase.expiry_date ), parseISO( offer.end_date ) );
}

export function creditCardExpiresBeforeSubscription( purchase: Purchase ): boolean {
	if ( 'credit_card' !== purchase.payment_type ) {
		return false;
	}
	// Some purchases have no expiry date, so there is nothing to compare against.
	if ( ! purchase.expiry_date ) {
		return false;
	}
	// For 100 years plans, the credit card will probably always expire before
	// the subscription so we should only consider this true if we are close to
	// the expiration date.
	if (
		purchase.bill_period_days === SubscriptionBillPeriod.PLAN_CENTENNIAL_PERIOD &&
		! isCloseToExpiration( purchase )
	) {
		return false;
	}

	// Use payment_expiry_date if available for more accurate expiry checking
	if ( purchase.payment_expiry_date ) {
		// Both dates are in UTC (YYYY-MM-DD format), parse and compare them
		return isAfter( parseISO( purchase.expiry_date ), parseISO( purchase.payment_expiry_date ) );
	}

	// Fall back to payment_expiry for backward compatibility
	if ( ! purchase.payment_expiry ) {
		return false;
	}
	return isAfter(
		parseISO( purchase.expiry_date ),
		getDateFromCreditCardExpiry( purchase.payment_expiry )
	);
}

export function creditCardHasAlreadyExpired( purchase: Purchase ): boolean {
	if ( 'credit_card' !== purchase.payment_type ) {
		return false;
	}
	// For 100 years plans, the credit card will probably always expire before
	// the subscription so we should only consider this true if we are close to
	// the expiration date.
	if (
		purchase.bill_period_days === SubscriptionBillPeriod.PLAN_CENTENNIAL_PERIOD &&
		! isCloseToExpiration( purchase )
	) {
		return false;
	}

	// Use payment_expiry_date if available for more accurate expiry checking
	if ( purchase.payment_expiry_date ) {
		// Compare current UTC date with payment expiry date (both YYYY-MM-DD in UTC)
		return isAfter( startOfDay( new Date() ), parseISO( purchase.payment_expiry_date ) );
	}

	// Fall back to payment_expiry for backward compatibility
	if ( ! purchase.payment_expiry ) {
		return false;
	}
	return isAfter(
		startOfDay( new Date() ),
		getDateFromCreditCardExpiry( purchase.payment_expiry )
	);
}

export function isTransferredOwnership(
	purchaseId: string | number,
	transferredOwnershipPurchases: Purchase[]
): boolean {
	return transferredOwnershipPurchases.some(
		( purchase ) => String( purchase.ID ) === String( purchaseId )
	);
}

/**
 * Subscription meta marker for purchases billed through Automattic for Agencies.
 *
 * The marker is either the bare value or the value followed by a separator and an instance key,
 * such as `is-a4a:example.com`, for products that can be bought more than once on the same site.
 */
const A4A_SUBSCRIPTION_META = 'is-a4a';
const A4A_SUBSCRIPTION_META_SEPARATOR = ':';

export function isA4ASubscriptionMeta( meta: string | null | undefined ): boolean {
	if ( ! meta ) {
		return false;
	}

	return (
		meta === A4A_SUBSCRIPTION_META ||
		meta.startsWith( A4A_SUBSCRIPTION_META + A4A_SUBSCRIPTION_META_SEPARATOR )
	);
}

export function isA4ABillingDragonPurchase( purchase: Purchase ): boolean {
	return isA4ASubscriptionMeta( purchase.meta );
}

export function isA4AHoldingSitePurchase( purchase: Purchase ): boolean {
	return purchase.is_attached_to_holding_site && isA4ABillingDragonPurchase( purchase );
}

export function isAkismetHoldingSitePurchase( purchase: Purchase ): boolean {
	return purchase.is_attached_to_holding_site && purchase.product_type === 'akismet';
}

export function isMarketplacePlugin( purchase: Purchase ): boolean {
	return (
		purchase.product_type.startsWith( 'marketplace' ) || purchase.product_type === 'saas_plugin'
	);
}

export function isMarketplaceHoldingSitePurchase( purchase: Purchase ): boolean {
	return purchase.is_attached_to_holding_site && purchase.product_type === 'saas_plugin';
}

export function isJetpackHoldingSitePurchase( purchase: Purchase ): boolean {
	return purchase.is_attached_to_holding_site && purchase.product_type === 'jetpack';
}

export function isStudioCodeHoldingSitePurchase( purchase: Purchase ): boolean {
	return purchase.is_attached_to_holding_site && purchase.product_type === 'studio_code';
}

export function isGiftedPlanPurchase( purchase: Purchase ): boolean {
	return (
		purchase.is_attached_to_holding_site &&
		isDotcomPlan( purchase ) &&
		! isA4ABillingDragonPurchase( purchase )
	);
}

export function isReceivedGiftPurchase(
	purchase: Purchase
): purchase is Purchase & { wpcom_gift_buyer_name: string } {
	return Boolean( purchase.wpcom_gift_buyer_name );
}

export function isReceivedGiftStillPrepaid(
	purchase: Purchase
): purchase is Purchase & { wpcom_gift_buyer_name: string } {
	return (
		isReceivedGiftPurchase( purchase ) &&
		! purchase.is_rechargeable &&
		! purchase.is_renewal &&
		! isExpiredOrRemoved( purchase )
	);
}

/**
 * Whether site-scoped endpoints can be called for this purchase's `blog_id`.
 *
 * Holding-site purchases (siteless Akismet/Jetpack/Marketplace/A4A) are attached
 * to a placeholder blog the user is not a member of, so `/sites/{blog_id}/…`
 * returns `403 authorization_required`. The dashboard's auth layer reads that as
 * a signed-out session and redirects to `/log-in`, which bounces straight back —
 * an infinite loop. Gate site queries and site-dependent UI on this.
 */
export function hasQueryableSite( purchase: Purchase ): boolean {
	return Boolean( purchase.blog_id ) && ! purchase.is_attached_to_holding_site;
}

/**
 * Return the bill period as a sentence case string. Note that Purchae includes
 * this text already as `bill_period_label` but it is not sentence case and has
 * no punctuation.
 */
export function getBillPeriodLabel( purchase: Purchase ): string {
	switch ( purchase.bill_period_days ) {
		case SubscriptionBillPeriod.PLAN_MONTHLY_PERIOD:
			return __( 'Per month.' );
		case SubscriptionBillPeriod.PLAN_ANNUAL_PERIOD:
			return __( 'Per year.' );
		case SubscriptionBillPeriod.PLAN_BIENNIAL_PERIOD:
			return __( 'Every two years.' );
		case SubscriptionBillPeriod.PLAN_TRIENNIAL_PERIOD:
			return __( 'Every three years.' );
		case SubscriptionBillPeriod.PLAN_QUADRENNIAL_PERIOD:
			return __( 'Every four years.' );
		case SubscriptionBillPeriod.PLAN_QUINQUENNIAL_PERIOD:
			return __( 'Every five years.' );
		case SubscriptionBillPeriod.PLAN_SEXENNIAL_PERIOD:
			return __( 'Every six years.' );
		case SubscriptionBillPeriod.PLAN_SEPTENNIAL_PERIOD:
			return __( 'Every seven years.' );
		case SubscriptionBillPeriod.PLAN_OCTENNIAL_PERIOD:
			return __( 'Every eight years.' );
		case SubscriptionBillPeriod.PLAN_NOVENNIAL_PERIOD:
			return __( 'Every nine years.' );
		case SubscriptionBillPeriod.PLAN_DECENNIAL_PERIOD:
			return __( 'Every ten years.' );
		case SubscriptionBillPeriod.PLAN_CENTENNIAL_PERIOD:
			return __( 'Every hundred years.' );
		default:
			return purchase.bill_period_label;
	}
}

/**
 * Return the title for a purchase for display.
 *
 * Usually this is just the `product_name`, but some products are displayed
 * differently. For example, domains are displayed with the domain name as the
 * title and the product name as the subtitle (see `getSubtitleForDisplay`).
 */
export function getTitleForDisplay( purchase: Purchase, includeProductType = true ): string {
	if ( purchase.is_hundred_year_domain ) {
		return __( '100-Year Domain Registration' );
	}

	if (
		purchase.is_jetpack_ai_product &&
		purchase.renewal_price_tier_usage_quantity &&
		purchase.price_tier_list?.length
	) {
		// translators: productName is the name of the product and quantity is a number
		return sprintf( __( '%(productName)s (%(quantity)s requests per month)' ), {
			productName: purchase.product_name,
			quantity: formatNumber( purchase.renewal_price_tier_usage_quantity ),
		} );
	}

	if (
		purchase.is_jetpack_stats_product &&
		! purchase.is_free_jetpack_stats_product &&
		purchase.renewal_price_tier_usage_quantity &&
		purchase.price_tier_list?.length
	) {
		// translators: productName is the name of the product and quantity is a number
		return sprintf( __( '%(productName)s (%(quantity)s views per month)' ), {
			productName: purchase.product_name,
			quantity: formatNumber( purchase.renewal_price_tier_usage_quantity ),
		} );
	}

	if (
		AI_CREDITS_PRODUCTS.includes( purchase.product_slug ) &&
		purchase.renewal_price_tier_usage_quantity
	) {
		return getAiCreditsTitle( purchase.product_name, purchase.renewal_price_tier_usage_quantity );
	}

	if (
		'wordpress_com_1gb_space_addon_yearly' === purchase.product_slug &&
		purchase.renewal_price_tier_usage_quantity
	) {
		// translators: %(productName)s is the name of the product and %(quantity)s is a number (GB stands for GigaBytes)
		return sprintf( __( '%(productName)s %(quantity)s GB' ), {
			productName: purchase.product_name,
			quantity: String( purchase.renewal_price_tier_usage_quantity ),
		} );
	}

	if ( purchase.meta && ( purchase.is_domain_registration || purchase.is_domain ) ) {
		return purchase.meta;
	}

	if (
		isAkismetPro500Plan( purchase.product_slug ) &&
		purchase.renewal_price_tier_usage_quantity &&
		purchase.renewal_price_tier_usage_quantity > 1
	) {
		/* translators: %(productName)s is the product name "Akismet Pro", %(requests)s is a formatted number of requests/month */
		return sprintf( __( '%(productName)s (%(requests)s requests/month)' ), {
			productName: purchase.product_name.replace( /\s*\(.*$/, '' ).trim(),
			requests: formatNumber( 500 * purchase.renewal_price_tier_usage_quantity ),
		} );
	}

	if ( purchase.is_plan ) {
		if ( includeProductType ) {
			/* translators: %(productName)s is the product name "WordPress.com Personal" */
			return sprintf( __( '%(productName)s Plan' ), {
				productName: purchase.product_name.replace( /\s*\(.*$/, '' ).trim(),
			} );
		}
		return purchase.product_name.replace( /\s*\(.*$/, '' ).trim();
	}

	return purchase.product_name;
}

export function formatGiftTitle( productName: string, recipientName?: string ): string {
	return recipientName
		? // translators: %(productName)s is a plan name like "WordPress.com Premium", %(recipientName)s is the name of the person receiving the gift
			sprintf( __( 'Gift: %(productName)s for %(recipientName)s' ), { productName, recipientName } )
		: // translators: %(productName)s is a plan name like "WordPress.com Premium"
			sprintf( __( 'Gift: %(productName)s' ), { productName } );
}

export function getGiftTitleForDisplay( purchase: Purchase, recipientName?: string ): string {
	return formatGiftTitle( getTitleForDisplay( purchase, false ), recipientName );
}

export function getTitleForListDisplay( purchase: Purchase, includeProductType = true ): string {
	if ( isGiftedPlanPurchase( purchase ) ) {
		return getGiftTitleForDisplay( purchase );
	}
	if ( purchase.is_domain_registration && purchase.meta ) {
		if ( purchase.is_hundred_year_domain ) {
			// translators: %s is the domain name, e.g. "100-Year Domain Registration: example.com"
			return sprintf( __( '100-Year Domain Registration: %s' ), purchase.meta );
		}
		// translators: %s is the domain name, e.g. "Domain Registration: example.com"
		return sprintf( __( 'Domain Registration: %s' ), purchase.meta );
	}
	return getTitleForDisplay( purchase, includeProductType );
}

/**
 * Return a short description of a purchase, usually used as a subtitle for that
 * purchase's product name (as defined by `getTitleForDisplay`).
 *
 * Notably, domains typically have their title as the domain name itself and
 * the product type as the subtitle.
 */
export function getSubtitleForDisplay( purchase: Purchase ): string | null {
	if ( 'theme' === purchase.product_type ) {
		return __( 'Premium Theme' );
	}

	if ( 'concierge-session' === purchase.product_slug ) {
		return __( 'One-on-one Support' );
	}

	if ( purchase.partner_name ) {
		if ( purchase.partner_type && [ 'agency', 'a4a_agency' ].includes( purchase.partner_type ) ) {
			return __( 'Agency Managed Plan' );
		}

		return __( 'Host Managed Plan' );
	}

	if ( purchase.is_plan ) {
		return null;
	}

	if ( purchase.is_domain_registration ) {
		return purchase.product_name;
	}

	if ( purchase.product_slug === 'domain_map' ) {
		return purchase.product_name;
	}

	if ( purchase.is_attached_to_holding_site && purchase.product_type === 'akismet' ) {
		return null;
	}

	if ( purchase.is_attached_to_holding_site && purchase.product_type === 'saas_plugin' ) {
		return null;
	}

	if ( purchase.is_attached_to_holding_site && isA4AHoldingSitePurchase( purchase ) ) {
		return null;
	}

	if ( purchase.is_google_workspace_product && purchase.meta ) {
		return sprintf(
			// translators: %(domain)s is the domain name of the site
			__( 'Mailboxes and Productivity Tools at %(domain)s' ),
			{
				domain: purchase.meta,
			}
		);
	}

	if ( purchase.is_titan_mail_product && purchase.meta ) {
		return sprintf(
			// translators: %(domain)s is the domain name of the site
			__( 'Mailboxes at %(domain)s' ),
			{
				domain: purchase.meta,
			}
		);
	}

	if ( purchase.product_type === 'marketplace_plugin' || purchase.product_type === 'saas_plugin' ) {
		return __( 'Plugin' );
	}

	if ( purchase.meta ) {
		return purchase.meta;
	}

	return null;
}

export function isJetpackCrmProduct( keyOrSlug: string ): boolean {
	return (
		keyOrSlug.startsWith( 'jetpack-complete' ) ||
		keyOrSlug.startsWith( 'jetpack_complete' ) ||
		keyOrSlug.startsWith( 'jetpack-pro_' ) ||
		keyOrSlug.startsWith( 'jetpack_pro_' ) ||
		keyOrSlug.startsWith( 'jetpack-crm' ) ||
		keyOrSlug.startsWith( 'jetpack_crm' )
	);
}

type ObjectWithProductSlug = { product_slug?: string };

export function isTitanMail( purchase: Purchase | ObjectWithProductSlug ): boolean {
	if ( ! purchase.product_slug ) {
		return false;
	}

	return ( Object.values( TitanMailSlugs ) as readonly string[] ).includes( purchase.product_slug );
}

export function isGoogleWorkspace( purchase: Purchase | ObjectWithProductSlug ): boolean {
	return (
		purchase.product_slug === GoogleWorkspaceSlugs.GOOGLE_WORKSPACE_BUSINESS_STARTER_MONTHLY ||
		purchase.product_slug === GoogleWorkspaceSlugs.GOOGLE_WORKSPACE_BUSINESS_STARTER_YEARLY
	);
}

export function isDomainTransfer( purchase: Purchase | ObjectWithProductSlug ): boolean {
	return purchase.product_slug === DomainProductSlugs.TRANSFER_IN;
}

/**
 * A domain connection (also known as a domain mapping): a domain registered
 * elsewhere that points at a WordPress.com site.
 */
export function isDomainMapping( purchase: Purchase | ObjectWithProductSlug ): boolean {
	return purchase.product_slug === DomainProductSlugs.DOMAIN_MAPPING;
}

export function isSiteRedirect( purchase: Purchase ): boolean {
	return purchase.product_slug === OFFSITE_REDIRECT;
}

/**
 * Checks if a product is a DIFM (Do It For Me) product.
 */
export function isDIFMProduct( product: ObjectWithProductSlug ): boolean {
	return product.product_slug === WPCOM_DIFM_LITE;
}

/**
 * Checks if a product is a tiered volume space addon.
 */
export function isTieredVolumeSpaceAddon( product: ObjectWithProductSlug ): boolean {
	return product.product_slug === PRODUCT_1GB_SPACE;
}

const SPACE_UPGRADE_SLUGS = [
	'1gb_space_upgrade',
	'5gb_space_upgrade',
	'10gb_space_upgrade',
	'50gb_space_upgrade',
	'100gb_space_upgrade',
];

export function isStorageUpgrade( purchase: Purchase ): boolean {
	return (
		SPACE_UPGRADE_SLUGS.includes( purchase.product_slug ) || isTieredVolumeSpaceAddon( purchase )
	);
}

/**
 * Checks if a product is a Jetpack Search product.
 */
export function isJetpackSearch( product: ObjectWithProductSlug ): boolean {
	return product.product_slug
		? Object.keys( JetpackSearchProducts ).includes( product.product_slug )
		: false;
}

const JETPACK_STATS_PAID_PRODUCT_SLUGS = [
	'jetpack_stats_bi_yearly',
	'jetpack_stats_yearly',
	'jetpack_stats_monthly',
	'jetpack_stats_pwyw_yearly',
] as const;

/**
 * Checks if a product slug is a paid Jetpack Stats product.
 */
export function isJetpackStatsPaidProductSlug( productSlug: string | undefined ): boolean {
	return productSlug
		? ( JETPACK_STATS_PAID_PRODUCT_SLUGS as readonly string[] ).includes( productSlug )
		: false;
}

export function isJetpackT1SecurityPlan( purchase: Purchase ): boolean {
	const securityT1Slugs = [
		JetpackPlans.PLAN_JETPACK_SECURITY_T1_YEARLY,
		JetpackPlans.PLAN_JETPACK_SECURITY_T1_MONTHLY,
		JetpackPlans.PLAN_JETPACK_SECURITY_T1_BI_YEARLY,
	] as const;
	return securityT1Slugs.includes( purchase.product_slug as ( typeof securityT1Slugs )[ number ] );
}

export function isStorageUpgradeEligible( purchase: Purchase ): boolean {
	return purchase.is_jetpack_backup_t1 || isJetpackT1SecurityPlan( purchase );
}

export function isDotcomPlan( purchase: Purchase ): boolean {
	return purchase.is_plan && ! purchase.is_jetpack_plan_or_product;
}

function getServicePathForCheckoutFromPurchase( purchase: Purchase ): string {
	if ( isAkismetProduct( purchase ) ) {
		return 'akismet/';
	}
	if ( isMarketplaceHoldingSitePurchase( purchase ) ) {
		return 'marketplace/';
	}
	return '';
}

export function getRenewalUrlFromPurchase( purchase: Purchase, backUrl?: string ): string {
	return getRenewUrlForPurchases( [ purchase ], backUrl );
}

/**
 * `backUrl` is where checkout returns to, whether the renewal goes through or is
 * abandoned. It defaults to the dashboard page the user is on, so surfaces
 * outside the dashboard have to say where they are.
 *
 * Checkout turns a renewal of a removed subscription into a new purchase, so by
 * default a successful one returns to the new subscription's page rather than
 * to the removed one.
 */
export function getRenewUrlForPurchases( purchases: Purchase[], backUrl?: string ): string {
	if ( purchases.length < 1 ) {
		throw new Error( 'Could not find product slug or purchase id for renewal.' );
	}
	const purchaseIds = purchases.map( ( purchase ) => purchase.ID ).join( ',' );
	// Siteless Akismet and Marketplace renewals keep the service in the path
	// because the route is what selects the service-specific checkout
	// experience. Everything else renews from the subscription ID alone.
	const servicePath = getServicePathForCheckoutFromPurchase( purchases[ 0 ] );

	const cancelTo = backUrl ?? redirectToDashboardLink( { supportBackport: true } );
	const redirectTo =
		backUrl ??
		( purchases.length === 1 && isRemoved( purchases[ 0 ] )
			? getPurchaseSettingsRedirectBase( purchases[ 0 ] )
			: cancelTo );

	return addQueryArgs( wpcomLink( `/checkout/${ servicePath }renew/${ purchaseIds }` ), {
		cancel_to: cancelTo,
		redirect_to: redirectTo,
	} );
}

/**
 * Determines if the purchase needs to renew soon.
 *
 * This will return true if the purchase is either already expired or
 * expiring/renewing soon.
 *
 * The intention here is to identify purchases that the user might reasonably
 * want to manually renew (regardless of whether they are also scheduled to
 * auto-renew).
 */
export function needsToRenewSoon( purchase: Purchase ): boolean {
	// Skip purchases that never need to renew or that can't be renewed.
	if (
		isOneTimePurchase( purchase ) ||
		purchase.partner_type ||
		! purchase.is_renewable ||
		! purchase.can_explicit_renew
	) {
		return false;
	}
	// Include purchases past expiry (grace period) that are still renewable
	const isPastExpiry = new Date( purchase.expiry_date ) < new Date();
	return isCloseToExpiration( purchase ) || isPastExpiry;
}

export function isPartnerPurchase(
	purchase: Purchase
): purchase is Purchase & { partner_name: string } {
	return !! purchase.partner_name;
}

export function isAgencyPartnerType( partnerType: string ) {
	if ( ! partnerType ) {
		return false;
	}
	return [ 'agency', 'a4a_agency' ].includes( partnerType );
}

/**
 * Determines whether the specified product slug refers to either G Suite or Google Workspace.
 */
export function isGSuiteOrGoogleWorkspaceProductSlug( productSlug: string ): boolean {
	return isGSuiteProductSlug( productSlug ) || isGoogleWorkspaceProductSlug( productSlug );
}

/**
 * Determines whether the specified product slug is for Google Workspace Business Starter.
 */
function isGoogleWorkspaceProductSlug( productSlug: string ): boolean {
	return (
		[
			GoogleWorkspaceSlugs.GOOGLE_WORKSPACE_BUSINESS_STARTER_MONTHLY,
			GoogleWorkspaceSlugs.GOOGLE_WORKSPACE_BUSINESS_STARTER_YEARLY,
		] as readonly string[]
	 ).includes( productSlug );
}

export function isNonDomainSubscription( purchase: Purchase ): boolean {
	if ( purchase.is_domain_registration ) {
		return false;
	}
	if ( isOneTimePurchase( purchase ) ) {
		return false;
	}
	return true;
}

/**
 * Returns a purchase object that corresponds to that subscription's included domain.
 *
 * This can return any type of domain subscription that is eligible to be
 * included with the plan by virtue of having used the plan's domain credit
 * (including domain registrations, domain transfers, and domain mappings).
 *
 * Even if a domain is included with the plan, it will not be returned here if
 * the domain was paid for separately (e.g., if it was renewed on its own).
 * @param   {Purchase[]} sitePurchases  array of purchase objects
 * @param   {Purchase | undefined} subscriptionPurchase  subscription purchase object
 * @returns {Purchase | undefined} domain purchase if there is one, null if none found or not a subscription object passed
 */
export const getIncludedDomainPurchase = (
	sitePurchases: Purchase[],
	subscriptionPurchase: Purchase | undefined
): Purchase | undefined => {
	if ( ! subscriptionPurchase || ! isNonDomainSubscription( subscriptionPurchase ) ) {
		return;
	}

	const { included_domain: includedDomain } = subscriptionPurchase;
	const found = sitePurchases.find(
		( purchase ) =>
			purchase.is_domain && includedDomain === purchase.meta && purchase.cost_to_unbundle_display
	);
	return found;
};

export function hasAmountAvailableToRefund( purchase: Purchase ) {
	return purchase.refund_amount > 0;
}

/**
 * Returns the refund for an instant downgrade to `toProductId`, or 0 if
 * `refund_options` omits that product. Use this instead of
 * `total_refund_amount`, which is the larger refund for removing the plan.
 */
export function getDowngradeRefundAmount( purchase: Purchase, toProductId?: number ): number {
	return (
		purchase.refund_options?.find( ( option ) => option.to_product_id === toProductId )
			?.refund_amount ?? 0
	);
}

/**
 * Returns true if the plan is eligible for an instant, self-serve downgrade,
 * performed now via the cancel endpoint rather than scheduled for renewal.
 *
 * The server answers this directly through `is_instant_downgrade_available`,
 * which already accounts for expiry and for receipts worth nothing (a comped
 * plan or a 100%-off coupon downgrades instantly and simply issues no refund).
 * Do not reintroduce a `is_refundable` check here: that asks a different
 * question and gave the wrong answer for zero-cost purchases.
 *
 * This is distinct from {@link isExpiredAndInGracePeriod}, which gates the
 * downgrade-to-checkout flow for plans whose expiry date has already passed.
 */
export function isWithinRefundWindowDowngradeEligible( purchase: Purchase ): boolean {
	return (
		purchase.is_plan_type_downgradable &&
		purchase.is_plan &&
		purchase.is_instant_downgrade_available
	);
}

/**
 * Whether to offer this purchase downgrade options as well as upgrades. Covers
 * three downgrade flows: past expiry (downgrade-to-checkout), within refund
 * window (instant downgrade), and active downgradable plan (delayed downgrade).
 *
 * Only ever true for WordPress.com plans.
 */
export function isPurchaseDowngradeEligible( purchase: Purchase ): boolean {
	return purchase.is_plan && purchase.is_plan_type_downgradable;
}

/**
 * Returns the purchase cancellation flow.
 */
export function getPurchaseCancellationFlowType( purchase: Purchase ): CancelFlowType {
	const isPlanRefundable = purchase.is_refundable;
	const isPlanAutoRenewing = purchase.is_auto_renew_enabled;

	if ( isPlanRefundable && hasAmountAvailableToRefund( purchase ) ) {
		// If the subscription is refundable the subscription should be removed immediately.
		return CANCEL_FLOW_TYPE.CANCEL_WITH_REFUND;
	}

	// Expired purchases (that aren't refundable) use the removal flow, matching
	// the "Remove" button on the details page.
	if ( isExpiredOrRemoved( purchase ) ) {
		return CANCEL_FLOW_TYPE.REMOVE;
	}

	if ( ! isPlanRefundable && isPlanAutoRenewing ) {
		// If the subscription is not refundable and auto-renew is on turn off auto-renew.
		return CANCEL_FLOW_TYPE.CANCEL_AUTORENEW;
	}

	// If the subscription is not refundable and auto-renew is off subscription should be removed immediately.
	return CANCEL_FLOW_TYPE.REMOVE;
}

/**
 * Cancel intent sourced from the entry point the user came from.
 * `cancel`      = clicked "Cancel subscription" on Purchase Settings.
 * `remove`      = clicked "Remove subscription / Remove {product}" on Purchase Settings.
 * `auto-renew`  = toggled off auto-renew on Purchase Settings.
 * Absent means flag-off, old deep link, or flow-type heuristic fallback.
 */
export type CancelIntent = 'cancel' | 'remove' | 'auto-renew';

export function getCancelIntentFromSearch( search: { intent?: unknown } ): CancelIntent | null {
	return search.intent === 'cancel' || search.intent === 'remove' || search.intent === 'auto-renew'
		? search.intent
		: null;
}

/**
 * The set of UI variants the cancel/confirmation screens can render. Currently
 * 1:1 with CancelIntent — kept as a separate alias because callers often
 * compute a display variant from intent plus a flow-type fallback.
 */
export type DisplayVariant = 'cancel' | 'remove' | 'auto-renew';

/**
 * Derives which screen variant to show from intent, with a flow-type fallback when intent is absent.
 */
export function getDisplayVariant(
	intent: CancelIntent | null,
	flowType: CancelFlowType
): DisplayVariant {
	if ( intent ) {
		return intent;
	}
	return flowType === CANCEL_FLOW_TYPE.REMOVE ? 'remove' : 'cancel';
}

/**
 * Derives which backend mutation to run from intent + purchase state.
 * Falls back to getPurchaseCancellationFlowType when intent is absent or the intent/state combo is invalid.
 */
export function getMutationFlowType(
	intent: CancelIntent | null,
	purchase: Purchase
): CancelFlowType {
	if ( ! intent ) {
		return getPurchaseCancellationFlowType( purchase );
	}

	// 'cancel' and 'auto-renew' both map to the disable-auto-renew flow when
	// auto-renew is on; both fall back to flow-type otherwise.
	if ( intent === 'cancel' || intent === 'auto-renew' ) {
		if ( purchase.is_auto_renew_enabled ) {
			return CANCEL_FLOW_TYPE.CANCEL_AUTORENEW;
		}
		return getPurchaseCancellationFlowType( purchase );
	}

	// intent === 'remove': refundability alone decides the endpoint. A purchase
	// still inside its refund window goes through cancel-and-refund rather than
	// the bare DELETE — auto-renew is typically already off by the time Remove is
	// offered (the user cancelled first), so it must not gate the refund.
	if ( hasAmountAvailableToRefund( purchase ) ) {
		return CANCEL_FLOW_TYPE.CANCEL_WITH_REFUND;
	}
	return CANCEL_FLOW_TYPE.REMOVE;
}

/**
 * Returns true if a list of products includes a product with a matching product or store product slug.
 */
export function isCentennialPurchase( purchase: Purchase ): boolean {
	return (
		purchase.bill_period_days === SubscriptionBillPeriod.PLAN_CENTENNIAL_PERIOD ||
		purchase.is_hundred_year_domain
	);
}

export const hasMarketplaceProduct = ( productsList: Product[], searchSlug: string ): boolean =>
	// storeProductSlug is from the legacy store_products system, billing_product_slug is from
	// the non-legacy billing system and for marketplace plugins will match the slug of the plugin
	// by convention.
	Object.entries( productsList ).some(
		( [ storeProductSlug, { product_type, billing_product_slug } ] ) =>
			( searchSlug === storeProductSlug || searchSlug === billing_product_slug ) &&
			// additional type check needed when called from JS context
			typeof product_type === 'string' &&
			// SaaS products are also considered marketplace products
			( product_type.startsWith( 'marketplace' ) || product_type === 'saas_plugin' )
	);

/**
 * Sentence naming what the next renewal will actually charge when a delayed
 * downgrade is scheduled, since the purchase's own renewal price is still the
 * current plan's. Returns null when there is no downgrade price to show, or
 * when the sentence isn't translated into the user's language yet.
 */
export function getDelayedDowngradeRenewalPriceText(
	purchase: Purchase,
	hasEnTranslation: ( single: string ) => boolean
): string | null {
	if (
		! purchase.is_delayed_downgrade_pending ||
		purchase.delayed_downgrade_price_integer == null
	) {
		return null;
	}
	if (
		! hasEnTranslation(
			'Because of your scheduled downgrade, your next renewal will be %(price)s.'
		)
	) {
		return null;
	}
	return sprintf(
		/* translators: %(price)s is a monetary amount, e.g. $20 */
		__( 'Because of your scheduled downgrade, your next renewal will be %(price)s.' ),
		{
			price: formatCurrency( purchase.delayed_downgrade_price_integer, purchase.currency_code, {
				isSmallestUnit: true,
				stripZeros: true,
			} ),
		}
	);
}
