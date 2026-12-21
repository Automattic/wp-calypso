import type { SubscriptionBillPeriodValue } from '../constants';

export interface RefundOptions {
	to_product_id: number;
	refund_amount: number;
	refund_currency_symbol: string;
}

export type DowngradeInfo =
	| {
			to_product_id: number;
			can_change_now: true;
			refund_amount: number;
			/** The refund in the currency's smallest unit (eg: cents). */
			refund_integer: number;
			/** The refund's currency code (eg: USD). */
			refund_currency: string;
	  }
	| {
			to_product_id: number;
			can_change_now: false;
			refund_amount: null;
			refund_integer: null;
			refund_currency: null;
	  };

export interface RawPurchaseIntroductoryOffer {
	cost_per_interval: number;
	cost_per_interval_integer: number;
	end_date: string;
	interval_count: number;
	interval_unit: string;
	is_within_period: boolean;
	transition_after_renewal_count: number;
	is_next_renewal_using_offer: boolean;
	remaining_renewals_using_offer: number;
	should_prorate_when_offer_ends: boolean;
	is_next_renewal_prorated: boolean;
}

export interface PriceTierEntry {
	minimum_units: number;
	maximum_units?: null | number;
	minimum_price: number;
	minimum_price_display: string;
	maximum_price: number;
	maximum_price_display?: string | null;
	maximum_price_monthly_display?: string;

	/**
	 * If set, is used to transform the usage/quantity of units used to derive the number of units
	 * we want to bill the customer for, before multiplying by the per_unit_fee.
	 *
	 * To put simply, the purpose of this attribute is to bill the customer at a different granularity compared to their usage.
	 */
	transform_quantity_divide_by?: number | null;

	/**
	 * Used for rounding the number of units we want to bill the customer for (which is derived after dividing the
	 * usage/quantity of units by the `transform_quantity_divide_by` number).
	 *
	 * Used only when `transform_quantity_divide_by` is set. Possible values are: `up`, `down`
	 */
	transform_quantity_round?: string | null;

	/**
	 * The amount in the currency's smallest unit that this tier costs per unit.
	 */
	per_unit_fee?: number | null;

	/**
	 * The amount in the currency's smallest unit that this tier costs as a flat fee (for the entire tier).
	 */
	flat_fee?: number | null;
}

/**
 * A subscription or one-time purchase.
 *
 * To determine if the subscription is active or not, use the
 * `subscription_status` property.
 *
 * Corresponds to a WordPress.com Store Subscription.
 */
export interface Purchase {
	/**
	 * The WordPress.com subscription ID number.
	 */
	ID: number;

	amount: number;

	/**
	 * The ID number of a WordPress.com purchase whose renewal will renew this
	 * purchase (eg: the plan or domain registration for a domain connection).
	 */
	attached_to_purchase_id: number | null;

	advertised_total_upload_space_in_gb?: number | null;

	auto_renew_coupon_code: string | null;
	auto_renew_coupon_discount_percentage: number | null;

	/**
	 * The number of days in the bill period type. This is not necessarily the
	 * number of days in every billing period! It's just a numeric key that is
	 * close to the average billing period for this billing plan. For example,
	 * `31` means "monthly" although the expiry date may be fewer than 31 days
	 * from the last renewal. `-1` means that it does not expire.
	 */
	bill_period_days: SubscriptionBillPeriodValue;

	bill_period_label: string;
	most_recent_renew_date: string;
	can_disable_auto_renew: boolean;
	can_reenable_auto_renewal: boolean;
	async_pending_payment_block_is_set: boolean;

	/**
	 * Similar to `is_renewable` except that this determines if the user is
	 * allowed to manually renew this subscription right now, whereas
	 * `is_renewable` only determines if the subscription is the kind of
	 * subscription that can be manually renewed.
	 */
	can_explicit_renew: boolean;

	/**
	 * If this upgrade is a domain and a domain credit was used to purchase it,
	 * and the plan is within its refund period, then `cost_to_unbundle_display`
	 * will be the formatted amount of the amount that would be withheld to keep
	 * the domain if the plan is cancelled.
	 *
	 * If there is nothing that would be withheld, this will be null.
	 */
	cost_to_unbundle_display: undefined | string;

	/**
	 * True if this subscription is within the refund window of its initial
	 * purchase (i.e. not a renewal). Used to determine whether a bundled domain
	 * can be cancelled together with its plan for a full refund.
	 */
	is_within_initial_refund_window: boolean;

	price_text: string;
	price_tier_list: Array< PriceTierEntry >;
	currency_code: string;
	currency_symbol: string;
	description: string;
	domain: string;
	domain_registration_agreement_url: string | undefined;
	blog_created_date: string;
	expiry_date: string;

	/**
	 * A coarse, display-oriented summary of where this purchase is in its
	 * lifecycle. Derived on the backend from
	 * `Store_Subscription::get_expiry_status()`, which combines the subscription
	 * status, the expiry date, whether it expires "soon", and whether it is
	 * configured to auto-renew. One of:
	 *
	 * - 'active': Active, has a future expiry date, and set to auto-renew, but
	 *   renewal is not imminent (more than ~3 months away; ~10 days for monthly
	 *   plans). Renews automatically on the renewal date. No action needed.
	 *
	 * - 'auto-renewing': Same as 'active' but renewal IS imminent (within the
	 *   "expiring soon" window). Will auto-renew on the renewal date.
	 *
	 * - 'manual-renew': Active, has a future expiry date, but NOT set to
	 *   auto-renew and not yet expiring soon. The user must renew manually
	 *   before the expiry date or it will lapse.
	 *
	 * - 'expiring': Active, expiring soon but NOT yet past its expiry date, and
	 *   NOT going to auto-renew. This is the "needs attention" state: the
	 *   purchase is still active but will lapse unless renewed.
	 *
	 * - 'expired': The expiry date has passed. This covers BOTH a subscription
	 *   that is still active but past its expiry date — its post-expiry grace
	 *   period (`subscription_status === 'active'`), during which it can still be
	 *   renewed before being removed — and one that has since been removed
	 *   (`subscription_status !== 'active'`). See below.
	 *
	 * - 'included': This purchase is part of a bundle (e.g. a domain bundled
	 *   with a plan) and its lifecycle is governed by the parent subscription.
	 *   This overrides any of the above.
	 *
	 * - 'one-time-purchase': The purchase has no expiry time at all (a perpetual
	 *   purchase or a one-time product). Never renews and never lapses.
	 *
	 * Distinguishing the two 'expired' cases: both report `expiry_status` of
	 * 'expired'. While `subscription_status` is still 'active' the purchase is in
	 * its post-expiry grace period and can still be renewed; once it has been
	 * removed, `subscription_status` is no longer 'active'.
	 */
	expiry_status:
		| 'expiring'
		| 'included'
		| 'auto-renewing'
		| 'active'
		| 'manual-renew'
		| 'expired'
		| 'one-time-purchase';

	/**
	 * True if the subscription's expiry date has already passed, whether it is
	 * still active (i.e. in its post-expiry grace period) or has since been
	 * removed.
	 *
	 * This is about the expiry date specifically. It closely tracks
	 * `expiry_status === 'expired'`, which the backend also reports once the
	 * expiry date passes; the two only diverge for a subscription removed before
	 * its expiry date (which reports 'expired' while this stays false).
	 *
	 * Always false for purchases with no expiry time (one-time purchases and
	 * perpetual purchases).
	 */
	is_past_expiry_date: boolean;

	/**
	 * Whole days from today until the subscription expires, counted in UTC.
	 * Negative once the subscription has expired, and null for subscriptions
	 * that never expire (for example, one-time purchases).
	 *
	 * Don't use this in text that counts down to a date the viewer can also
	 * see; the fact that it is UTC-based means it can disagree by 1 day with
	 * the viewer's own time zone. For example, a subscription expiration date
	 * of July 30 (midnight UTC) will be shown as July 29 in any timezone west
	 * of UTC (such as New York). As a result, the viewer will expect the
	 * displayed days until expiration to equal 2 any time during the day on
	 * July 27 in their time zone, and to equal 1 any time during the day on
	 * July 28 in their time zone, etc. To get that behavior, see
	 * `getCalendarDaysUntil` and `getRelativeDayString` in
	 * `client/dashboard/utils/datetime.ts` instead.
	 *
	 * By contrast, do use this when the answer should match the server's time
	 * rather than the viewer's time. If you want the count of days to change
	 * at the same moment the subscription itself can change state (for
	 * example, as soon as the subscription's `expiry_status` becomes
	 * "expired"), then this property is a good choice.
	 */
	days_until_expiry: number | null;

	iap_purchase_management_link: string | null;

	/**
	 * If this subscription is for a plan with a bundled domain, this will
	 * contain the domain name for that domain subscription. Otherwise this will
	 * be an empty string.
	 */
	included_domain: string;

	/**
	 * If this subscription is for a plan with a bundled domain, the ID of that
	 * domain's subscription. Otherwise null.
	 */
	included_domain_purchase_id: number | null;

	included_domain_purchase_amount: number;
	introductory_offer: RawPurchaseIntroductoryOffer | null;

	/**
	 * True if the subscription can be cancelled by the user (removed and
	 * possibly refunded). A subscription can be removable (see `is_removable`)
	 * even if it cannot be cancelled.
	 */
	is_cancelable: boolean;

	/**
	 * True if the site associated with this subscription is a holding site.
	 * That is, a site created only to hold the subscription for the user
	 * rather than a regular wpcom site that a user can view and manage.
	 */
	is_attached_to_holding_site: boolean;

	/** Name of the gift buyer once claimed by the current user; null otherwise. */
	wpcom_gift_buyer_name?: string | null;

	/**
	 * True if the subscription can be removed by the user (directly removed,
	 * without a refund). A subscription can still be cancelled (see
	 * `is_cancelable`) or refunded (see `is_refundable`) even if it is not
	 * removable.
	 */
	is_removable: boolean;

	/**
	 * True if the customer can refund, cancel or remove this purchase themselves.
	 *
	 * Set per product, not per user. Support can still act on the purchase.
	 * Optional in the response, so read it through `isManageableByUser()`.
	 */
	is_manageable_by_user?: boolean;

	/**
	 * True if this subscription has refundable receipts.
	 *
	 * If this is true, it means that it's possible the subscription could
	 * be refunded. It does not mean there is money that would be refunded! For
	 * that, check `total_refund_amount` instead. As an example, if a
	 * subscription has already been refunded, `is_refundable` may be true,
	 * but `total_refund_amount` will return a Store_Price of 0.
	 */
	is_refundable: boolean;

	/**
	 * True if this is a domain product (eg: registration, mapping, or transfer).
	 */
	is_domain: boolean;

	/**
	 * True if this is a domain registration product.
	 */
	is_domain_registration: boolean;

	is_trial_plan: boolean;
	is_pending_registration: boolean;
	is_free_jetpack_stats_product: boolean;
	is_jetpack_backup_t1: boolean;
	is_jetpack_legacy_plan: boolean;
	is_google_workspace_product: boolean;
	is_hundred_year_domain: boolean;
	is_iap_purchase: boolean;
	is_jetpack_plan_or_product: boolean;
	is_jetpack_ai_product: boolean;
	is_jetpack_stats_product: boolean;
	is_locked: boolean;
	is_plan: boolean;
	is_rechargeable: boolean;
	is_woo_hosted_product: boolean;

	/**
	 * Determine if this is a kind of subscription that can currently be manually
	 * renewed by the user, even if it cannot be renewed by the user right now.
	 *
	 * `can_explicit_renew` instead checks if the subscription can be manually
	 * renewed right now.
	 */
	is_renewable: boolean;

	is_renewal: boolean;
	is_titan_mail_product: boolean;
	is_woo_express_trial: boolean;

	/**
	 * The domain name of this product, if any.
	 */
	meta: string | undefined;

	/**
	 * The Ownership number.
	 */
	ownership_id: number;

	/**
	 * True when a Jetpack Start partner provisioned this subscription and bills
	 * the customer for it, so WordPress.com is not the merchant and self-serve
	 * subscription management does not apply. Shown as a "Host Managed Plan" or
	 * an "Agency Managed Plan" depending on `partner_type`.
	 *
	 * A4A subscriptions bought through the store carry partner details (see
	 * `partner_name`) but are billed here, so this is false for them.
	 */
	is_partner_managed: boolean;

	/**
	 * True for the `is_partner_managed` subscriptions a hosting partner rather
	 * than an agency provisioned. `is_cancelable` and `is_removable` are false
	 * for these, since cancelling has to happen at the host; agency-provisioned
	 * plans are bought through WordPress.com and can still be cancelled here.
	 */
	is_host_managed: boolean;

	partner_name: string | undefined;
	partner_slug: string | undefined;
	partner_type: string | undefined;
	partner_key_id: number | undefined;
	payment_name: string;

	/**
	 * The payment method attached to this subscription which will be re-used if
	 * the subscription renews and if auto-renew is turned on and if the payment
	 * method supports recharging.
	 *
	 * Typically this is the payment method last used to pay for this
	 * subscription, although it may have been changed.
	 *
	 * If there is no payment method set (eg: if the purchase was added manually
	 * by an admin), this will be undefined. If the subscription was purchased
	 * with credits, it will be `'credits'`.
	 */
	payment_type?:
		| 'credit_card'
		| 'paypal_direct'
		| 'paypal'
		| 'emergent-paywall'
		| 'brazil-tef'
		| 'id_wallet'
		| 'netbanking'
		| 'tef'
		| 'credits'
		| 'upi'
		| 'razorpay'
		| 'Apple App Store'
		| 'Google Play App Store';

	payment_card_display_brand: string | null;
	payment_country_name: string;
	payment_country_code: string | null;
	stored_details_id: string | null;
	pending_transfer: boolean;

	/**
	 * The WordPress.com Store product_id.
	 */
	product_id: number;

	product_name: string;
	product_slug: string;
	product_type: string;
	product_display_price: string;
	price_integer: number;
	total_refund_amount: number;
	total_refund_currency: string;
	total_refund_integer: number;
	total_refund_text: string;
	refund_amount: number;
	refund_integer: number;
	refund_text: string;
	refund_currency_symbol: string;
	refund_options: RefundOptions[] | null;
	refund_period_in_days: number;
	regular_price_text: string;
	regular_price_integer: number;

	/**
	 * The date of the next scheduled auto-renewal attempt (ISO 8601), or
	 * `undefined` when no renewal is scheduled.
	 *
	 * Populated only when the subscription is set to auto-renew and a renewal
	 * attempt is still upcoming. WordPress.com begins attempting renewals before
	 * a subscription expires (e.g. non-monthly WordPress.com plans first attempt
	 * ~30 days before `expiry_date`) and can keep attempting during the
	 * post-expiry grace period, so this date may fall before or after
	 * `expiry_date`.
	 *
	 * `undefined` means no attempt is scheduled: auto-renew is off, or the
	 * subscription is in its grace period past the final auto-renewal attempt.
	 * It does NOT fall back to the expiry date — read `expiry_date` explicitly
	 * where an expiry date is wanted. The server may also send an empty string
	 * for the same "unset" meaning; treat both as falsy.
	 */
	renew_date?: string;

	sale_amount?: number;
	sale_amount_integer?: number;

	/**
	 * The WordPress.com site ID number.
	 */
	blog_id: number;

	blogname: string;

	/**
	 * The domain of the purchase's site. Sites can have multiple domains but
	 * this one will usually be the "cannonical" one as far as the user-facing
	 * domain, with a few caveats.
	 *
	 * If the site has a domain mapping or a custom domain registration, the
	 * primary one will be shown here.
	 *
	 * Note that if the domain name includes a path (eg: 'example.com/blog'), it
	 * will be included in this value!!
	 *
	 * If the site has a site redirect active, this will be the *.wordpress.com
	 * subdomain.
	 *
	 * If there is an active Jetpack site using a domain that is mapped to the
	 * given site, this will be the *.wordpress.com subdomain.
	 */
	site_slug: string;

	subscribed_date: string;
	subscription_status: 'active' | 'inactive';
	renewal_price_tier_usage_quantity: number | undefined | null;

	/**
	 * The WordPress.com user ID number.
	 */
	user_id: number;

	/**
	 * True if auto-renew is enabled.
	 *
	 * IMPORTANT: Just because auto-renew is enabled does not mean that the
	 * purchase will attempt to auto-renew. If a purchase does not have a
	 * payment method attached, no auto-renew will be attempted.
	 */
	is_auto_renew_enabled: boolean;

	/**
	 * True if the purchase is past the UTC date of its first auto-renewal attempt.
	 *
	 * Once this is `true` the subscription has had at least one chance to renew
	 * itself and has not taken it.
	 *
	 * The same caveats as `is_past_last_auto_renew_attempt_date` apply: it is
	 * unaffected by whether auto-renew is actually enabled, and it is
	 * day-granular.
	 */
	is_past_first_auto_renew_attempt_date: boolean;

	/**
	 * True if the purchase is past the UTC date of its final auto-renewal attempt.
	 *
	 * Note that whether or not auto-renew is actually enabled has no bearing
	 * on the value of this property; it simply checks against the schedule for
	 * subscriptions of this type that do have auto-renew turned on.
	 *
	 * Also, since we don't know in advance the exact moment at which
	 * auto-renewals will happen, this property effectively has a granularity
	 * of one day; in other words, when this is `false` it is still possible
	 * that the final renewal attempt of the billing cycle actually already
	 * took place earlier on the same day. Nonetheless, this property is still
	 * useful to distinguish between expired subscriptions that might have
	 * remaining auto-renewal attempts and those that definitely do not.
	 */
	is_past_last_auto_renew_attempt_date: boolean;

	/**
	 * True if the purchase may still auto-renew: its subscription is active (not
	 * removed), auto-renew is enabled, it has a rechargeable payment method
	 * attached, and it is not past its final auto-renewal attempt date.
	 *
	 * This is the "a charge will actually be attempted" signal. Note it is a
	 * superset of the renewing `expiry_status` values: any purchase reported as
	 * `active` or `auto-renewing` necessarily satisfies this (those statuses
	 * already require a chargeable payment method), so it holds for both
	 * not-yet-expired auto-renewing purchases and grace-period purchases that may
	 * still recover via a remaining auto-renewal attempt.
	 *
	 * As with `is_past_last_auto_renew_attempt_date`, this is best-effort: the
	 * underlying dates are day-granular and a charge can still fail, so "might"
	 * is intentional.
	 */
	might_still_auto_renew: boolean;

	/**
	 * The ID of the stored payment method used for this subscription (the
	 * `stored_details_id` of the underlying payment method).
	 *
	 * Only set when the payment method is a stored card; undefined otherwise.
	 */
	payment_card_id: number | string | undefined;

	/**
	 * The lowercased card type/brand of the stored card (eg: 'visa' or
	 * 'mastercard').
	 *
	 * Only set when the payment method is a stored card; undefined otherwise.
	 */
	payment_card_type: string | undefined;

	/**
	 * The billing processor class name for the stored card, or undefined for
	 * the default (updatable) case.
	 *
	 * Used to determine whether the card number can be updated. Cards processed
	 * via CC & Paygate can be updated, so this stays undefined; EBANX cards
	 * cannot, so this is set to 'WPCOM_Billing_Ebanx' for them.
	 */
	payment_card_processor: string | undefined;

	/**
	 * A human-readable display string for the stored card, currently its last 4
	 * digits.
	 *
	 * Only set when the payment method is a stored card; undefined otherwise.
	 */
	payment_details: string | undefined;

	/**
	 * The expiry date in MM/YY if the payment method has one.
	 *
	 * Use `payment_expiry_date` if possible as it will be more accurate.
	 */
	payment_expiry: string | undefined;

	/**
	 * The expiry date in ISO 8601 (YYYY-MM-DD) if the payment method has one.
	 */
	payment_expiry_date: string | undefined;

	/**
	 * True if this subscription can be upgraded to a different one.
	 *
	 * If this is set, we will display an "Upgrade" link in some places. That
	 * link will typically go to the plans page for the site or some other
	 * location depending on the product. To cause these buttons to instead add
	 * a product directly to the cart, also set `upgrade_product_slug`.
	 *
	 * Note that a subscription may be upgradable even if it is past its expiry
	 * date (i.e. in its grace period). This allows lapsed customers to choose
	 * a different plan.
	 */
	is_upgradable: boolean;

	/**
	 * True if this subscription's plan can be downgraded to a different, lower
	 * plan type (eg: Business to Personal).
	 *
	 * Only ever true for WordPress.com plans. Like `is_upgradable`, it may
	 * return true for expired subscriptions that are in their grace period, to
	 * allow lapsed customers to downgrade to a lower plan.
	 */
	is_plan_type_downgradable: boolean;

	/**
	 * True if this subscription's plan can be downgraded to a shorter billing
	 * term of the same plan (eg: annual to monthly).
	 *
	 * Gated by the same eligibility rules as `is_plan_type_downgradable`.
	 */
	is_plan_term_downgradable: boolean;

	/**
	 * True if this subscription's plan can be downgraded instantly, right now,
	 * rather than having the change scheduled for its next renewal.
	 *
	 * When this is true, `POST /wpcom/v2/upgrades/$purchase_id/cancel` with
	 * `{ type: 'downgrade', to_product_id }` will be accepted and will provision
	 * the lower plan immediately.
	 *
	 * This is not the same question as `is_refundable`, and must not be derived
	 * from it. In particular it is true for a refundable receipt worth nothing
	 * (a comped plan, a 100%-off coupon, or a purchase paid entirely with
	 * credits) — the instant downgrade is still valid, it just issues no refund.
	 * For whether any money would come back, check `total_refund_amount`.
	 *
	 * It is also true for a renewal that is still within its own refund window,
	 * not only for an initial purchase, so it is unrelated to
	 * `is_within_initial_refund_window`.
	 */
	is_instant_downgrade_available: boolean;

	/**
	 * True if deactivating this subscription will cause the site to be reverted
	 * from an Atomic site to a Simple site. This is only true if the site is
	 * currently on the Atomic architecture and removing this subscription would
	 * leave the site with no other products that provide the ATOMIC feature.
	 */
	will_atomic_revert_after_removal: boolean;

	/**
	 * True if this purchase should prevent the site from being deleted.
	 *
	 * When a site has any purchase with this flag set to true, the site
	 * deletion flow should require the user to cancel these purchases first.
	 */
	blocks_site_deletion: boolean;

	/**
	 * True if the multisite dashboard should show a notice at the top of the
	 * purchase management page thanking the user for their purchase and letting
	 * them know that they will be billed at the regular price next renewal.
	 */
	should_show_cancellation_offer_notice: boolean;

	/**
	 * The percentage (0 - 100%) that this purchase was discounted by when the
	 * customer accepted the cancellation offer, rounded the nearest whole
	 * number.
	 */
	cancellation_offer_notice_discount_percentage: number | null;

	/**
	 * True when a delayed downgrade has been scheduled for this subscription.
	 * The plan will be downgraded at the next renewal rather than immediately.
	 * See `delayed_downgrade_to_product_slug` for the target plan.
	 */
	is_delayed_downgrade_pending: boolean;

	/**
	 * The product slug of the plan this subscription will downgrade to at
	 * renewal, or null when no delayed downgrade is scheduled.
	 */
	delayed_downgrade_to_product_slug: string | null;

	/**
	 * What the next renewal will charge once the scheduled delayed downgrade
	 * takes effect, in the smallest unit of `currency_code` and excluding
	 * taxes. This is priced from the billing plan pinned when the downgrade was
	 * scheduled, so it matches the pre-renewal email and the eventual charge
	 * rather than `price_integer`, which is the current plan's renewal price.
	 *
	 * Null when no delayed downgrade is scheduled or the target price cannot
	 * be resolved; undefined from backends that predate the field.
	 */
	delayed_downgrade_price_integer?: number | null;

	/**
	 * The billing period, in days, of the plan the scheduled delayed downgrade
	 * moves to (see `bill_period_days`). A value shorter than
	 * `bill_period_days` means the change also shortens the term, e.g. from
	 * yearly to monthly.
	 *
	 * Null when no delayed downgrade is scheduled; undefined from backends that
	 * predate the field.
	 */
	delayed_downgrade_bill_period_days?: SubscriptionBillPeriodValue | null;
}

export type RawPurchase = Purchase & {
	/**
	 * NOTE: this is currently a numeric string but we are trying to transition
	 * it to a number. By typing it as both, we force consumers to be able to
	 * handle both situations which should make the transition easier.
	 */
	ID: number | string;
	attached_to_purchase_id: number | string | null;
	ownership_id: number | string;
	product_id: number | string;
	blog_id: number | string;
	user_id: number | string;
	/**
	 * NOTE: this is currently the string "true" if true and undefined if
	 * false, but we are transitioning to a boolean. By typing it as both, we
	 * force consumers to be able to handle both situations which should make
	 * the transition easier.
	 */
	is_domain: boolean | 'true' | undefined;
	is_domain_registration: boolean | 'true' | undefined;
};

export interface PurchaseDowngradeOptions {
	type: 'downgrade';
	to_product_id: number;
}

export interface PurchaseCancelOptions {
	/**
	 * If this is a legacy premium theme the product_id is necessary to find
	 * the subscription.
	 */
	product_id: number;

	/**
	 * If true, when cancelling a plan that has a bundled domain, the domain
	 * will also be cancelled.
	 */
	cancel_bundled_domain: boolean;

	/**
	 * The experiment variation name for the refund email A/B test.
	 * When 'treatment', the backend sends the wpcom-2022 themed email.
	 */
	email_variant?: 'treatment' | 'control';
}

/**
 * A feature that would be lost if the subscription is cancelled
 */
export interface CancellationFeature {
	/**
	 * Unique identifier for the feature (e.g., "feature-ad-free-experience")
	 */
	feature_id: string;

	/**
	 * Display title for the feature
	 */
	title: string;

	/**
	 * Description of what the feature provides
	 * May be empty string for some features
	 */
	description: string;

	/**
	 * What losing the feature changes, for cancellation screens only (e.g. the
	 * site address a custom primary domain falls back to). Empty or absent
	 * when there is nothing to add.
	 */
	loss_description?: string;
}

/**
 * Response from the upgrades cancel features endpoint
 * GET /wpcom/v2/upgrades/{subscription_id}/cancel-features
 */
export interface UpgradesCancelFeaturesResponse {
	/**
	 * The subscription ID that was requested
	 */
	subscription_id: number;

	/**
	 * The product ID associated with this subscription
	 */
	product_id: number;

	/**
	 * The product slug (e.g., "personal-bundle", "business-bundle")
	 */
	product_slug: string;

	/**
	 * Array of features that would be lost if this subscription is cancelled
	 */
	features: CancellationFeature[];

	/**
	 * When `target_product_slug` is passed, whether the change moves from an
	 * annual-or-longer term to a monthly one. Always false without a target.
	 */
	is_change_to_monthly?: boolean;
}
