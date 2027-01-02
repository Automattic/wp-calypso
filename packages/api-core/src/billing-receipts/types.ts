import type { IntroductoryOfferTerms } from '@automattic/shopping-cart';

export interface TaxBreakdownEntry {
	label: string;
	rate: number;
	rate_display: string;
	local_tax_collected: number;
	local_tax_collected_integer: number;
}

export interface TaxVendorInfo {
	/**
	 * The country code for this info.
	 */
	country_code: string;

	/**
	 * The mailing address to display on receipts as a list of strings (each
	 * string should be on its own line).
	 */
	address: string[];

	/**
	 * An object containing tax names and corresponding vendor ids that are used for the user's country
	 *
	 * This will deprecate the vat_id and tax_name properties
	 * For now, those two properties will stay in place for backwards compatibility
	 *
	 * Key:   The localized name of the tax (eg: "VAT", "GST", etc.).
	 * Value: A8c vendor id for that specific tax
	 */
	tax_name_and_vendor_id_array: Record< string, string >;

	/**
	 * The localized name of the tax (eg: "VAT", "GST", etc.).
	 * @deprecated This is still in place for backwards compability with cached clients
	 */
	tax_name: string;
}

/**
 * The buyer's tax identity as the document currently standing for a receipt
 * states it: the reissue that supersedes it where there is one, and the receipt
 * as issued where there is not.
 *
 * Not the same as the user's current details from `userTaxDetailsQuery`, which
 * describe who they are today rather than who the receipt was issued to. Prefer
 * this whenever rendering a receipt.
 *
 * Same shape as the `/me/vat-info` response minus `can_user_edit`, so either
 * can be handed to the same renderer.
 */
export interface TaxCustomerInfo {
	/**
	 * Uppercase country code, or an empty string where none is on record.
	 */
	country: string;
	id: string | null;
	name: string | null;
	address: string | null;
}

export interface ReceiptItemCostOverride {
	id: number;
	human_readable_reason: string;
	override_code: string;
	does_override_original_cost: boolean;
	old_price_integer: number;
	new_price_integer: number;
	/**
	 * The coupon code the customer applied that caused this override, or null
	 * for any other override, including automatic sale coupons.
	 */
	coupon_code: string | null;
}

export interface ReceiptItemGift {
	/**
	 * Can be an empty string.
	 */
	recipient_name: string;
	/**
	 * Can be an empty string.
	 */
	recipient_email: string;
	is_claimed: boolean;
	/**
	 * Same format as `Receipt.date`, or null until the gift is claimed.
	 */
	claimed_at: string | null;
}

export interface ReceiptItem {
	id: number;
	type:
		| 'new purchase'
		| 'start trial'
		| 'recurring'
		| 'refund'
		| 'refund_cancelled'
		| 'refund_failed'
		| 'cancellation'
		| 'stop recurring'
		| 'start recurring'
		| 'transfer in'
		| 'transfer out'
		| 'authorize'
		| 'update card'
		| 'reactivation'
		| 'receive gift renewal';
	type_localized: string;
	domain: string | null;
	/**
	 * An empty string for a gift the user bought that has since been claimed.
	 */
	site_id: number | '';
	subtotal_integer: number;
	tax_integer: number;
	amount_integer: number;
	currency: string;
	licensed_quantity: number | null;
	new_quantity: number;
	product: string;
	product_id: number;
	product_name_en: string;
	product_type: string;
	product_slug: string;
	variation: string;
	variation_slug: string;
	months_per_renewal_interval: number | null;
	wpcom_product_slug: string;
	store_subscription_id?: number | null;
	cost_overrides: ReceiptItemCostOverride[];
	volume: number;
	credits_used: number | null;
	introductory_offer_terms: IntroductoryOfferTerms | null;
	price_tier_slug: string;
	saas_redirect_url: string;
	is_plan: boolean;
	is_domain_registration: boolean;
	/**
	 * True if this item is for the domain that received a free first-year domain
	 * credit in this purchase: a plan's domain credit (from a plan bought in the
	 * same purchase or one the site already has) or a marketplace add-on's free
	 * .blog domain. Set on every domain product for that domain, including its
	 * mapping. Same as `is_bundled` on a shopping cart product.
	 *
	 * Unrelated to `domain_bundle_group_id`.
	 */
	uses_free_domain_credit: boolean;
	/**
	 * The ID shared by domains that were bought together as a group suggested
	 * by domain search, or null if this item was not part of such a group.
	 * Same as `extra.domain_bundle_group_id` on a shopping cart product.
	 *
	 * Unrelated to `uses_free_domain_credit`.
	 */
	domain_bundle_group_id: string | null;
	/**
	 * The store product slug of the plan this item was upgraded from (for
	 * example a Woo Express trial), or null if this item was not an upgrade.
	 */
	previous_plan_slug: string | null;
	/**
	 * The product's meta value, as on `/me/transactions` purchases: the domain
	 * for domain, email and site-redirect products, or the theme ID for a theme.
	 * Null on rows other than purchases (refunds, chargebacks and so on), where
	 * the underlying note is free text.
	 */
	meta: string | null;
	/**
	 * True for a domain transfer whose provisioning waits on the customer.
	 * Only set by the single-receipt endpoint; always false in the
	 * billing-history list.
	 */
	delayed_provisioning: boolean;
	/**
	 * True for a 100-year domain registration or transfer. In the
	 * billing-history list, a 100-year transfer that is still in progress shows
	 * false; the single-receipt endpoint also checks the transfer's options.
	 */
	is_hundred_year_domain: boolean;
	/**
	 * Details of a plan the user bought as a gift. Null for anything else, but
	 * also for some older claimed gifts, whose receipt still has the
	 * `wpcom_gift` checkout type.
	 */
	gift?: ReceiptItemGift | null;
}

export interface Receipt {
	id: number;
	service: string;
	service_slug: string;
	currency: string;
	subtotal_integer: number;
	tax_integer: number;
	amount_integer: number;
	tax_country_code: string;
	tax_state?: string;
	tax_is_for_business?: boolean | null;
	date: string;
	desc: string;
	org: string;
	address: string | null;
	icon: string;
	url: string;
	support: string;
	pay_ref: string;
	pay_part: string;
	cc_type: string;
	cc_display_brand: string;
	cc_num: string;
	cc_name: string;
	cc_email: string;
	items: ReceiptItem[];
	tax_vendor_info?: TaxVendorInfo;
	/**
	 * Optional only because responses cached before this field shipped will not
	 * carry it; the API always sends it. Fall back to the user's current details
	 * when it is absent.
	 */
	tax_customer_info?: TaxCustomerInfo;
	tax_breakdown?: TaxBreakdownEntry[];
	checkout_type?: string;
	/**
	 * Line items that failed to provision during checkout, keyed by site (blog) ID.
	 * Only populated when the receipt is fetched with `include_failed_purchases=true`;
	 * omitted otherwise. Used to surface partial-failure orders on the failed-purchases page.
	 */
	failed_purchases?: Record<
		string,
		Array< {
			product_meta: string;
			product_id: string | number;
			product_slug: string;
			product_cost: string | number;
			product_name: string;
		} >
	>;
}
