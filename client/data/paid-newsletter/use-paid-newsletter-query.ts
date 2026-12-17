import { keepPreviousData, useQuery } from '@tanstack/react-query';
import wp from 'calypso/lib/wp';

export type StepId = 'reset' | 'content' | 'subscribers' | 'summary';

/**
 * @param {'initial'|'skipped'|'importing'|'done'|'expired'|'pending'} status
 * initial: Default state of the import
 * expired: Import has been completed and reset
 * done: Import has been completed but not reset
 * pending: Subscribers are uploaded and are waiting to be imported
 */
export type StepStatus = 'initial' | 'skipped' | 'importing' | 'done' | 'expired' | 'pending';

interface ContentStepContentProgress {
	completed: number;
	total: number;
}

// FIXME We're actually not using this data in the importing content step...
export interface ContentStepContent {
	importStatus: string;
	progress: {
		attachment: ContentStepContentProgress;
		comment: ContentStepContentProgress;
		page: ContentStepContentProgress;
		post: ContentStepContentProgress;
	};
}

export type CompSkipReason =
	'no_tier' | 'multiple_tiers' | 'chosen_tier_gone' | 'tier_lookup_failed';

export type PaidFailedEmailCode =
	| 'no_subscription'
	| 'no_customer'
	| 'customer_mismatch'
	| 'failed_to_cancel'
	| 'no_payment_method'
	| 'import_failed';

export interface PaidFailedEmail {
	email: string;
	code?: PaidFailedEmailCode;
	error?: string;
}

export interface SubscribersStepContent {
	available_tiers?: Product[];
	connect_url?: string;
	is_connected_stripe: boolean;
	map_plans?: Record< string, string >;
	comp_stripe_plan_id?: string;
	comp_product_id?: number | null;
	account_display?: string;
	plans?: Plan[];
	meta?: {
		email_count: string;
		id: number;
		paid_subscribers_count: string;
		comp_count?: number;
		platform: string;
		scheduled_at: string;
		status: string;
		subscribed_count: string | null;
		already_subscribed_count: string | null;
		failed_subscribed_count: string | null;
		paid_subscribed_count: string | null;
		paid_already_subscribed_count: string | null;
		paid_failed_subscribed_count: string | null;
		paid_failed_emails?: PaidFailedEmail[];
		comp_subscribed_count: string | null;
		comp_already_subscribed_count: string | null;
		comp_failed_subscribed_count: string | null;
		comp_failed_emails?: { email: string; reason: string }[];
		comp_skip_reason?: CompSkipReason | null;
		timestamp: string;
	};
}

export interface Product {
	currency: string;
	id: number;
	interval: string;
	price: string;
	title: string;
	// The id of the monthly anchor this product belongs to, or 0 on an anchor itself.
	tier?: number;
}

export interface Plan {
	active_subscriptions: number;
	is_active: boolean;
	name: string;
	plan_amount_decimal: number;
	plan_currency: string;
	plan_id: string;
	plan_interval: string;
	product_id: string;
}

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface SummaryStepContent {}

interface Step< T > {
	status: StepStatus;
	content?: T;
}

export interface Steps {
	content: Step< ContentStepContent >;
	subscribers: Step< SubscribersStepContent >;
	summary: Step< SummaryStepContent >;
}

export interface PaidNewsletterData {
	import_url: string;
	current_step: StepId;
	steps: Steps;
}

const REFRESH_INTERVAL = 2000; // every 2 seconds.

export const usePaidNewsletterQuery = (
	engine: string,
	currentStep: StepId,
	siteId?: number,
	autoRefresh?: boolean,
	newsletterLocation?: string
) => {
	const params = {
		engine: engine,
		current_step: currentStep,
		...( newsletterLocation && { newsletter_location: newsletterLocation } ),
	};

	return useQuery( {
		enabled: !! siteId,
		// eslint-disable-next-line @tanstack/query/exhaustive-deps
		queryKey: [ 'paid-newsletter-importer', siteId, engine ],
		queryFn: (): Promise< PaidNewsletterData > => {
			return wp.req.get(
				{
					path: `/sites/${ siteId }/site-importer/paid-newsletter`,
					apiNamespace: 'wpcom/v2',
				},
				params
			);
		},
		placeholderData: keepPreviousData,
		refetchOnWindowFocus: true,
		staleTime: 6000, // 10 minutes
		refetchInterval: autoRefresh ? REFRESH_INTERVAL : false,
	} );
};
