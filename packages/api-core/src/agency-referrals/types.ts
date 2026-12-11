export interface ReferralClient {
	id: number;
	email: string;
}

export interface ReferralPurchaseSubscription {
	id: string;
	product_name: string;
	purchase_price?: string;
	purchase_currency?: string;
	billing_interval_unit?: string;
	status: string;
	expiry?: string;
	is_auto_renew_enabled: boolean;
	is_refundable?: boolean;
}

export interface ReferralPurchaseLicense {
	license_key: string;
	quantity?: number | null;
	issued_at: string;
	attached_at: string | null;
	revoked_at: string | null;
}

export interface ReferralPurchaseMeta {
	titan_domain?: string | null;
	titan_plan?: string | null;
}

export interface ReferralPurchaseCommissions {
	estimated_commission_current_quarter: number;
	estimated_commission_previous_quarter: number;
}

export interface ReferralPurchase {
	status: string;
	product_id: number;
	quantity: number;
	license: ReferralPurchaseLicense;
	site_assigned: string;
	meta?: ReferralPurchaseMeta;
	subscription?: ReferralPurchaseSubscription;
	commissions?: ReferralPurchaseCommissions;
	referral_id: number;
}

/**
 * A single referral as returned by GET /agency/{agencyId}/referrals.
 */
export interface ReferralApiResponse {
	id: number;
	client: ReferralClient;
	products: ReferralPurchase[];
	status: string;
	checkout_url: string;
	/**
	 * Unix timestamp (seconds) when the payment link emailed to the client
	 * expires. Only set for pending referrals with a recorded email send; null
	 * (or missing on older backends) when no expiry is known.
	 */
	link_expires_at?: number | null;
}

export type ReferralFlowType = 'send' | 'copy';

export interface ReferralLogoPayload {
	type: 'profile' | 'custom' | 'none';
	url?: string;
}

/**
 * Body of POST /agency/{agencyId}/referrals: a payment request for a client.
 */
export interface CreateReferralParams {
	client_email: string;
	client_message: string;
	/** Comma-separated product ids. */
	product_ids: string;
	licenses?: { product_id: number; license_id: number }[];
	flow_type: ReferralFlowType;
	logo?: ReferralLogoPayload;
}

/**
 * Body of POST /agency/{agencyId}/referral-email-preview.
 */
export interface ReferralEmailPreviewParams {
	product_ids: number[];
	greeting_line: string;
	logo_url?: string;
	term_pricing: 'monthly' | 'yearly';
}

export interface ReferralEmailPreview {
	html: string;
}

/**
 * Referrals grouped by client, as consumed by the Referrals dashboard.
 */
export interface Referral {
	id: number;
	client: ReferralClient;
	purchases: ReferralPurchase[];
	purchaseStatuses: string[];
	referralStatuses: string[];
	referrals: ReferralApiResponse[];
}

export interface ReferralCommissionPayoutInvoice {
	payment_date: string;
	paid_amount: number;
	commission_amount: number;
}

export interface ReferralCommissionPayoutProduct {
	product_id: number;
	product_name: string;
	total_amount: number;
	total_commission: number;
	invoices?: ReferralCommissionPayoutInvoice[];
}

export interface ReferralCommissionPayoutClient {
	client_user_id: number | 'N/A';
	email: string;
	total_amount: number;
	total_commission: number;
	products: ReferralCommissionPayoutProduct[];
}

export interface ReferralCommissionPayout {
	total_amount: number;
	total_commission: number;
	start_date: string;
	end_date: string;
	next_payout_date: string;
	client_data: ReferralCommissionPayoutClient[];
}
