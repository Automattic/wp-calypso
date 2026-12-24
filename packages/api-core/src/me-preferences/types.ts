import type { View } from '@wordpress/dataviews';

export interface HostingDashboardOptIn {
	value: 'unset' | 'opt-in' | 'opt-out' | 'forced-opt-in' | 'forced-opt-out';
	updated_at: string; // ISO date string
}

export interface WordPressLabsOptIn {
	value: 'unset' | 'opt-in' | 'opt-out';
	updated_at: string; // ISO date string
}

export interface LandingPagePreference {
	updatedAt: number; // Result of Date.now()
}

export interface SitesLandingPage extends LandingPagePreference {
	useSitesAsLandingPage: boolean;
}

export interface ReaderLandingPage extends LandingPagePreference {
	useReaderAsLandingPage: boolean;
}

export interface LoggedInHomepagePreference {
	show: boolean;
	updatedAt: number; // Result of Date.now()
}

export interface VisitCounter {
	count: number;
	lastUpdated: number | null; // Result of Date.now(), or null before the first visit
}

export interface CancelFlowStart {
	time: number; // Unix timestamp (seconds) of the latest start
	purchase_id: number;
}

export interface A4AFeedbackEntry {
	lastSubmittedAt?: number;
	lastSkippedAt?: number;
}

export type ReaderSidebarSection = 'social' | 'lists' | 'tags';

export interface UserPreferences {
	'account-email-recovery-snoozed-until'?: number;
	recentSites?: number[];
	'hosting-dashboard-color-scheme'?: 'light' | 'dark' | 'system';
	'hosting-dashboard-opt-in'?: HostingDashboardOptIn;
	'hosting-dashboard-dark-mode-announcement-dismissed'?: string; // Timestamp when the user dismissed the notice
	[ key: `hosting-dashboard-dataviews-view-${ string }` ]: View | undefined;
	[ key: `hosting-dashboard-dataviews-layout-chosen-${ string }` ]: boolean | undefined; // Whether the user picked a layout, kept even when it matches the default
	[ key: `hosting-dashboard-visit-count-${ string }` ]: VisitCounter | undefined;
	[ key: `hosting-dashboard-overview-storage-notice-dismissed-${ number }` ]: string | undefined; // Timestamp when the user dismissed the notice
	[ key: `hosting-dashboard-tours-${ string }` ]: string; // ISO date string when the user completed the tours
	[ key: `hosting-dashboard-time-mismatch-warning-dismissed-${ number }` ]: string | undefined; // Timestamp when the user dismissed the notice
	[ key: `hosting-dashboard-wp-beta-notice-dismissed-${ number }` ]: string | undefined; // ISO timestamp when the user dismissed the beta notice for a site
	[ key: `hosting-dashboard-domain-dns-default-a-records-notice-dismissed-${ string }` ]:
		string | undefined; // ISO timestamp when the user dismissed the default A records notice for a domain
	[ key: `hosting-dashboard-domain-dns-default-cname-notice-dismissed-${ string }` ]:
		string | undefined; // ISO timestamp when the user dismissed the default WWW CNAME record notice for a domain
	/** The `auto_provisioned_at` of the certificate whose success notice the user dismissed for a domain. */
	[ key: `hosting-dashboard-ssl-auto-provision-notice-dismissed-${ string }` ]: number | undefined;
	'hosting-dashboard-welcome-notice-dismissed'?: string; // Timestamp when the user dismissed the notice
	'hosting-dashboard-difm-offer-dismissed'?: string; // ISO timestamp when the user dismissed the free DIFM offer, on any site
	'hosting-dashboard-gift-promo-bar-dismissed'?: string;
	'wordpress-labs-opt-in'?: WordPressLabsOptIn;
	'wordpress-labs-excluded-sites'?: number[]; // Site IDs excluded from an otherwise-opted-in account
	'account-recovery-interstitial-snoozed-until'?: number; // Unix timestamp (seconds) until which the account-recovery interstitial is snoozed; 0/unset means "never snoozed"
	'account-recovery-interstitial-dismiss-count'?: number; // How many times the user has dismissed the account-recovery interstitial; capped so we stop nudging after a few dismissals
	'reader-landing-page'?: ReaderLandingPage;
	'reader-seen-posts'?: boolean;
	'sites-landing-page'?: SitesLandingPage;
	'logged-in-homepage'?: LoggedInHomepagePreference;
	[ key: `cancel-flow-start-${ number }` ]: CancelFlowStart | undefined; // Keyed by site ID
	[ key: `free-plan-trial-notice-dismissed-${ number }` ]: string | undefined; // The trial stage whose notice the user dismissed, keyed by site ID
	[ key: `free-plan-trial-offer-dismissed-${ number }` ]: string | undefined; // ISO timestamp when the user dismissed the trial offer for a site
	[ key: `cancel-purchase-survey-completed-${ string | number }` ]: string | undefined;
	[ key: `cancellation-offer-accepted-notice-dismissed-${ string | number }` ]: string | undefined;
	'achievements-visibility'?: 'public' | 'private';
	'achievements-global-notifications'?: 'enabled' | 'disabled';
	'reader-profile-posts-visibility'?: 'public' | 'hidden';
	'reader-profile-sites-visibility'?: 'public' | 'hidden';
	'reader-profile-hidden-sites'?: number[];
	'reader-sidebar-hidden-sections'?: ReaderSidebarSection[];
	two_step_security_key_reregister_required?: boolean;
	'a4a-dashboard-pd-not-approved-popover'?: boolean;
	'a4a-marketplace-referral-band-folded'?: boolean;
	'a4a-referrals-bank-details-success-notice-seen'?: boolean;
	'a4a-marketplace-term-pricing'?: 'monthly' | 'yearly';
	/** Shared with the classic A4A dashboard: a milestone answered there is not asked again here. */
	'a4a-feedback'?: Record< string, A4AFeedbackEntry >;
	'notifications-subscriber-alerts-enabled'?: boolean;
	/** Timestamp of the Pressable usage-limit notification the user dismissed. */
	'pressable-limit-notification-dismissed'?: number;
	'a4a-agency-approval-notice-dismissed'?: boolean;
	/** The welcome tour section to pick back up at after leaving the tour to explore a page. */
	'a4a-dashboard-onboarding-tour-section'?: string;
	'a4a-overview-welcome-band-dismissed'?: boolean;
	/** Set when the user closes the Spacefast banner on the Prospect reports page. */
	'a4a-prospect-reports-spacefast-banner-dismissed'?: boolean;
	/** The `updated_at` of the opt-in the user was last welcomed to the new dashboard for. */
	'a4a-dashboard-welcome-notice-seen'?: string;
	/** Resources marked as read in the A4A Library, shared with the classic A4A dashboard. */
	'a4a-library-read-resources'?: number[];
	/** The `completed_at` of the migration whose completed notice the user dismissed for a site. */
	[ key: `site-migration-completed-notice-dismissed-${ number }` ]: number | undefined;
	/** Set when the user dismisses the copy completed notice for a site, which is only ever copied into once. */
	[ key: `site-copy-completed-notice-dismissed-${ number }` ]: boolean | undefined;
	/** The places outside the agency dashboard the agency asked not to be warned about again. */
	'a4a-crossover-dismissed'?: string[];
	/** Set when a Jetpack agency partner dismisses checkout's modal pointing them to the partner portal. */
	'agency-program-checkout-redirect-modal-dismissed'?: boolean;
	/** `true` when the user turned off the site tools Agents Manager offers to AI agents in their browser. */
	'agents-manager-webmcp-disabled'?: boolean;
}
