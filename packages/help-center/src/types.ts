import type { HelpCenterSite, SiteDetails } from '@automattic/data-stores';
import type { ReactElement } from 'react';

export type SupportProvider = 'zendesk' | 'odie' | 'zendesk-staging';

export interface Container {
	handleClose: () => void;
	defaultFooterContent?: ReactElement;
	isLoading?: boolean;
	hidden?: boolean;
	currentRoute?: string;
	/**
	 * Fill the whole window, for a page that shows nothing else.
	 */
	fullScreen?: boolean;
	/**
	 * Whether to offer the minimize and close controls. A window has its own; a frame relies on
	 * these, and then opens and closes like the panel. Defaults to whether it is a panel.
	 */
	hasPanelControls?: boolean;
}
export interface Header {
	isMinimized?: boolean;
	onMinimize?: () => void;
	onMaximize?: () => void;
	onDismiss: () => void;
	hasPanelControls?: boolean;
	isGuideExpanded?: boolean;
	/**
	 * Shrinks or expands the panel while it shows a guide. Omit it where the panel has one size.
	 */
	onToggleGuideExpanded?: () => void;
}

export interface SitePicker {
	ownershipResult: AnalysisReport;
	isSelfDeclaredSite: boolean;
	onSelfDeclaredSite: ( selfDeclared: boolean ) => void;
	disabled?: boolean;
}

export interface Article {
	title: string;
	link?: string;
	icon?: string;
	id?: string;
	post_id?: string;
	blog_id?: string;
	url?: { pathname: string; search: string } | string;
	is_external?: boolean;
}

export interface SearchResult {
	railcar: {
		railcar?: string;
		fetch_algo?: string;
		fetch_lang?: string;
		fetch_position?: string;
		fetch_query?: string;
		rec_post_id?: number;
		rec_blog_id?: number;
		session_id?: string;
	};
	link: string;
	title: string;
	content?: string;
	icon?: string;
	post_id?: number;
	blog_id?: number;
	source?: string;
}

export interface SupportTicket {
	id?: number;
	status: string;
	subject: string;
	time: Date;
	timestamp: number;
	type: string;
	url: string;
	when: string;
}

export type Mode = 'CHAT' | 'EMAIL' | 'FORUM';

interface Availability {
	is_precancellation_chat_open: boolean;
	force_email_support: boolean;
	force_email_support_test: boolean;
	is_difm_chat_open: boolean;
}

interface Eligibility {
	is_user_eligible: boolean;
	is_chat_restricted: boolean;
	wapuu_assistant_enabled: boolean;
	user_field_flow_name: string;
}

export interface HelpCenterCTAData {
	id: string;
	variant: string;
	url: string;
	title: string;
	description?: string;
	url_text?: string;
	/** Unix timestamp (UTC) in seconds representing the time of purchase. */
	purchased_at?: number;
	/** Plan family slug (e.g. "business", "commerce"). */
	plan_family?: string;
}

export interface SupportStatus {
	eligibility: Eligibility;
	availability: Availability;
}

export interface SupportActivity {
	id: number;
	status: string;
	subject: string;
	timestamp: number;
	channel: string;
}

type ResultType =
	'DISABLED' | 'LOADING' | 'OWNED_BY_USER' | 'WPORG' | 'UNKNOWN' | 'NOT_OWNED_BY_USER' | 'UNKNOWN';

export type AnalysisReport = {
	result: ResultType;
	site?: SiteDetails | HelpCenterSite;
	siteURL: string | undefined;
	isWpcom: boolean;
};

export type ContactOption = 'chat' | 'email';
