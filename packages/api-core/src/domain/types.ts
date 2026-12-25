import { DomainSummary, DomainTransferStatus, DomainTypes } from '../domain-list';

export const EmailSubscriptionStatus = {
	NO_SUBSCRIPTION: 'no_subscription',
	ACTIVE: 'active',
	DELETED: 'deleted',
	SUSPENDED: 'suspended',
} as const;

export type EmailSubscriptionStatus =
	( typeof EmailSubscriptionStatus )[ keyof typeof EmailSubscriptionStatus ];

export interface EmailSubscription {
	status: 'active' | 'pending' | 'suspended' | 'no_subscription' | 'other_provider' | 'unknown';
	product_slug: string;
	expiry_date: string;
	purchase_cost_per_mailbox?: EmailCost;
	renewal_cost_per_mailbox?: EmailCost;
	is_eligible_for_introductory_offer?: boolean;
}

export interface EmailCost {
	amount: number;
	currency: string;
	text: string;
}

export interface GoogleEmailSubscription extends EmailSubscription {
	total_user_count: number;
}

export interface TitanEmailSubscription extends EmailSubscription {
	order_id: number;
	maximum_mailbox_count: number;
}

export interface UpdateEmailForwardResponse {
	updated: boolean;
	verified: boolean;
}

export interface DomainLegalAgreement {
	url: string;
	title: string;
}

// The domain-details endpoint fills `domain_status` only when the request sets `include_status`.
// Without it the field is null, unlike the domain lists, which always fill it.
export interface Domain extends Omit< DomainSummary, 'domain_status' > {
	domain_status: DomainSummary[ 'domain_status' ] | null;
	a_records_required_for_mapping?: string[];
	auth_code_required: boolean;
	aftermarket_auction: boolean;
	auto_renewal_date: string;
	can_manage_name_servers: boolean;
	can_manage_dns_records: boolean;
	can_update_contact_info: boolean;
	can_transfer_to_any_user: boolean;
	can_transfer_to_other_site: boolean;
	cannot_manage_name_servers_reason: string | null;
	cannot_manage_dns_records_reason: string | null;
	cannot_update_contact_info_reason: string | null;
	current_user_can_manage: boolean;
	contact_info_disclosure_available: boolean;
	contact_info_disclosed: boolean;
	contact_verification_deadline: string | null;
	current_user_cannot_add_email_reason: {
		errors: {
			[ key: string ]: string[];
		};
	} | null;
	dnssec_records?: {
		dnskey: string[];
		ds_data: string[];
	};
	domain_locking_available: boolean;
	domain_registrant_email: string | null;
	domain_registration_agreement_url?: string;
	has_wpcom_nameservers: boolean;
	is_dnssec_enabled: boolean;
	is_dnssec_supported: boolean;
	is_domain_only_site: boolean;
	is_eligible_for_inbound_transfer: boolean;
	is_gravatar_domain: boolean;
	is_gravatar_restricted_domain: boolean;
	is_locked: boolean;
	is_mapped_to_atomic_site: boolean;
	is_pending_whois_update: boolean;
	is_root_domain_registered_with_automattic: boolean;
	is_redeemable: boolean;
	is_hundred_year_domain: boolean;
	is_icann_verification_suspended: boolean;
	is_subdomain: boolean;
	is_pending_icann_verification: boolean;
	is_wpcom_staging_domain?: boolean;
	move_to_new_site_pending: boolean;
	nominet_pending_contact_verification_request: boolean;
	nominet_domain_suspended: boolean;
	owner: string;
	private_domain: boolean;
	privacy_available: boolean;
	points_to_wpcom: boolean;
	pending_registration: boolean;
	pending_registration_at_registry: boolean;
	pending_registration_at_registry_url: string;
	pending_transfer: boolean;
	whois_update_unmodifiable_fields: string[];
	renewable_until: string;
	ssl_status: 'active' | 'disabled' | 'inactive' | 'newly_registered' | 'pending' | 'failed' | null;
	subdomain_part: string;
	transfer_status: DomainTransferStatus | null;
	transfer_away_eligible_at: string;
	type: DomainTypes;
	wpcom_domain?: boolean;
	registration_date: string;
	email_forwards_count?: number;
	google_apps_subscription?: GoogleEmailSubscription | null;
	titan_mail_subscription?: TitanEmailSubscription | null;
	transfer_start_date?: string;
	last_transfer_error: string;
	current_user_can_add_email: boolean;
	tld_maintenance_end_time: number;
}
