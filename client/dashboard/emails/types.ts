import { EmailProvider } from '@automattic/api-core';

export interface Email {
	id: string;
	emailAddress: string;
	type: 'mailbox' | 'forwarding';
	provider: EmailProvider;
	providerDisplayName: string;
	domainName: string;
	isDomainRemoved?: boolean;
	subscriptionId?: string;
	productSlug?: string;
	siteId?: string;
	siteName?: string;
	forwardingTo?: string;
	storageUsed?: number;
	storageLimit?: number;
	deletionRefusedMessage?: string;
	status:
		| 'active'
		| 'pending'
		| 'suspended'
		| 'expired'
		| 'domain_not_connected'
		| 'mx_records_missing'
		| 'google_pending_tos_acceptance'
		| 'unverified_forwards'
		| 'domain_activating'
		| 'no_subscription'
		| 'unused_mailboxes'
		| 'pending_deletion'
		| 'deletion_refused'
		| 'other_provider'
		| 'unknown';
}

export enum IntervalLength {
	Monthly = 'monthly',
	Annually = 'annually',
}

export enum MailboxProvider {
	Google = EmailProvider.Google,
	Titan = EmailProvider.Titan,
}

export enum TitanPlanTier {
	Pro = 'pro',
	Premium = 'premium',
	Ultra = 'ultra',
}
