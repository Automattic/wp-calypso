import type { ReferralApiResponse } from '../agency-referrals/types';

export interface JetpackLicenseMeta {
	a4a_is_dev_site?: string;
	a4a_was_dev_site?: string;
	a4a_dev_site_period_end?: string;
	a4a_dev_site_period_start?: string;
	a4a_transferred_subscription_id?: string;
	a4a_transferred_subscription_expiration?: string;
	/** The domain a Pressable Titan inbox license is for. */
	pressable_titan_domain?: string;
}

export interface JetpackLicenseSubscription {
	id: string;
	product_name: string;
	purchase_price: number;
	purchase_currency: string;
	billing_interval_unit: string;
	status: string;
	expiry: string | null;
	/** When the product's introductory offer (trial) ends, whether or not it is still running. */
	trial_end?: string | null;
	is_active_trial?: boolean;
	is_auto_renew_enabled: boolean;
	is_refundable: boolean;
}

export interface JetpackLicense {
	license_id: number;
	license_key: string;
	product_id: number;
	product: string;
	user_id: number | null;
	username: string | null;
	blog_id: number | null;
	siteurl: string | null;
	has_downloads: boolean;
	issued_at: string;
	attached_at: string | null;
	revoked_at: string | null;
	owner_type: string | null;
	quantity: number | null;
	parent_license_id: number | null;
	meta: JetpackLicenseMeta | null;
	/** Set when a client paid for this license through a referral. */
	referral: ReferralApiResponse | null;
	subscription?: JetpackLicenseSubscription | null;
}

export enum JetpackLicenseFilter {
	NotRevoked = 'not_revoked',
	Detached = 'detached',
	Attached = 'attached',
	Revoked = 'revoked',
	Standard = 'standard',
}

export enum JetpackLicenseSortField {
	IssuedAt = 'issued_at',
	AttachedAt = 'attached_at',
	RevokedAt = 'revoked_at',
}

export enum JetpackLicenseSortDirection {
	Ascending = 'asc',
	Descending = 'desc',
}

export interface FetchJetpackLicensesOptions {
	filter: JetpackLicenseFilter;
	search?: string;
	sortField: JetpackLicenseSortField;
	sortDirection: JetpackLicenseSortDirection;
}

export interface FetchJetpackLicensesPageOptions extends FetchJetpackLicensesOptions {
	page?: number;
	perPage?: number;
}

export interface JetpackLicensesPage {
	items: JetpackLicense[];
	total_items: number;
	items_per_page: number;
	total_pages: number;
}

export interface JetpackLicenseCounts {
	attached: number;
	detached: number;
	revoked: number;
	not_revoked: number;
	all: number;
	standard: number;
}

/** The compact license shape returned by the issue/assign/revoke endpoints. */
export interface IssuedJetpackLicense {
	license_id: number;
	license_key: string;
	quantity: number | null;
	parent_jetpack_license_id: string | null;
	issued_at: string;
	revoked_at: string | null;
}

export interface IssueJetpackLicensesInput {
	product: string;
	quantity: number;
	bundle?: boolean;
}

export interface JetpackLicenseDownloadUrl {
	download_url: string;
}

/** Free WordPress.com development-site licenses granted to an agency. */
export interface AgencyDevLicenses {
	licenses: JetpackLicense[];
	/** How many free development licenses are still unused. */
	available: number;
	/** How many free development licenses an agency can have in use at once. */
	limit: number;
}

/**
 * The store each of an agency's attached Woo licenses is on, according to WooCommerce.com,
 * keyed by license ID. `site_url` is null when WooCommerce.com could not be reached.
 */
export type WooCommerceLicenseSites = Record< string, { site_url: string | null } >;
