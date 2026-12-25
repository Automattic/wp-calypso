/* Parameter Interfaces */

export type SitePostState = 'publish' | 'draft' | 'trash' | 'future';

export interface AccountDetails {
	userID: number;
	username: string;
	email: string;
}

/**
 * @deprecated This interface should not be used. Instead, use `NewSiteResponse`.
 */
export interface SiteDetails {
	url: string;
	id: number;
	name: string;
}

export interface NewSiteParams {
	name: string;
	title: string;
	public?: number;
	find_available_url?: boolean;
	options?: Record< string, unknown >;
}

export interface NewPostParams {
	date?: Date;
	title: string;
	content?: string;
}
export interface SettingsParams {
	[ key: string ]: string | number;
}

export interface SiteSettingsParams {
	[ key: string ]: string | number | boolean;
}

export interface NewCommentParams {
	content: string;
}

/* Response Interfaces */

export interface SiteSettingsResponse {
	name: string;
	settings: { [ key: string ]: unknown };
}

export interface AdminMenuItem {
	slug: string;
	children?: AdminMenuItem[];
}

export type AdminMenuResponse = Array< AdminMenuItem >;

export interface BearerTokenResponse {
	success: true;
	data: {
		bearer_token: string;
		token_links: string[];
	};
}

export interface DomainData {
	blog_id: number;
	domain: string;
}

export interface AllDomainsResponse {
	domains: Array< DomainData >;
}

export interface CalypsoPreferences {
	recentSites?: number[];
	'account-recovery-interstitial-snoozed-until'?: number;
	[ key: string ]: unknown;
}

export interface CalypsoPreferencesResponse {
	calypso_preferences: CalypsoPreferences;
}

export interface MyAccountInformationResponse {
	ID: number;
	username: string;
	email: string;
	email_verified: boolean;
	primary_blog: number;
	primary_blog_url: string;
	language: string;
}

export interface NewUserResponse {
	code: number;
	body: {
		success: boolean;
		user_id: number;
		username: string;
		bearer_token: string;
		// A refused signup answers in this same envelope: the HTTP status is 200,
		// the refusal is the enveloped `code`, and these two say what it was.
		error?: string;
		message?: string;
	};
}

export interface NewSiteResponse {
	success: boolean;
	blog_details: {
		url: string;
		blogid: number;
		blogname: string;
		site_slug: string;
	};
}

export interface SiteDeletionResponse {
	ID: number;
	name: string;
	status: string;
}

export interface AccountClosureResponse {
	success: boolean;
}

// Raw `/me/purchases` (v1.2) items. `ID`/`product_id` come back as either
// strings or numbers depending on the endpoint, so both are accepted.
export interface Purchase {
	ID: string | number;
	product_id: string | number;
	product_slug: string;
	blog_id: string | number;
}

export type AllPurchasesResponse = Array< Purchase >;

// wpcom/v2 `/sites/{id}/atomic/transfers/latest`, trimmed to what teardown reads.
export interface AtomicTransfer {
	atomic_transfer_id: number;
	blog_id: number;
	status: string;
}

// helpers read and post it back.
// helpers read it. Products keep their untyped fields when posted back.
export interface CartProduct {
	product_slug: string;
	product_id?: number;
	meta?: string;
	extra?: Record< string, unknown >;
	volume?: number;
	quantity?: number | null;
}

export interface CartTaxLocation {
	country_code?: string;
	postal_code?: string;
	subdivision_code?: string;
	vat_id?: string;
	organization?: string;
	address?: string;
	city?: string;
	is_for_business?: boolean;
}

export interface ShoppingCartResponse {
	blog_id: number;
	coupon: string;
	products: CartProduct[];
	tax: { location: CartTaxLocation };
}

export interface PurchaseCancelParams {
	product_id: string | number;
	cancel_bundled_domain: 0 | 1;
	email_variant: 'control';
}

export interface NewInviteResponse {
	sent: string[];
	errors: string[];
}

export interface Invite {
	invite_key: string;
	role: string;
	is_pending: boolean;
	invite_date: string;
	user: {
		email: string | false; // Email address for the invited user, `false` once they have an account.
	};
	invited_by: {
		ID: number;
		login: string;
		site_ID: number; // Target site the user is invited to.
	};
}

// Export as Array to expose function calls of arrays.
export type AllInvitesResponse = Array< Invite >;

interface Widget {
	id: string;
	sidebar: string;
	position: number;
}

export type AllWidgetsResponse = Array< Widget >;

export interface DeleteInvitesResponse {
	deleted: string[];
	invalid: string[];
}

export interface PostResponse {
	ID: number;
	URL: string;
	title: string;
	status: 'trash' | 'publish' | 'private' | 'draft' | 'future' | 'deleted';
}

export interface NewMediaResponse {
	URL: string;
	title: string;
	file: string;
}

export interface ReaderMetadata {
	ID: number;
	site_ID: number;
	author: {
		ID: number;
		login: string;
	};
}

export interface ReaderResponse {
	posts: Array< ReaderMetadata >;
}

export interface NewCommentResponse {
	ID: number;
	raw_content: string;
}

export interface CommentLikeResponse {
	success: boolean;
	i_like: boolean;
	like_count: number;
}

export interface PluginResponse {
	id: string;
	slug: string;
	active: boolean;
	name: string;
}
export interface AllPluginsResponse {
	plugins: Array< PluginResponse >;
}

export interface PluginParams {
	active: boolean;
	[ key: string ]: string | number | boolean;
}
export interface PluginRemovalResponse {
	log: string[];
}

export interface JetpackSearchParams {
	query: string;
	size?: number;
	// Lots more of course -- add as needed!
}

export interface JetpackSearchResponse {
	results: unknown[];
	// Lots more of course -- add as needed!
}

export interface PublicizeConnection {
	ID: number;
	site_ID: number;
	label: string;
	external_ID: string;
}

export interface PublicizeConnectionDeletedResponse {
	ID: number;
	deleted: boolean;
}

export interface Subscriber {
	user_id: number;
	subscription_id: number;
	email_address: string;
	display_name: string;
	date_subscribed: string;
}

export interface SubscriberDeletedResponse {
	follower_id: string;
	deleted: true;
}

export interface PostCountsResponse {
	counts: {
		all: {
			publish: number;
			future: number;
			draft: number;
			trash: number;
		};
		mine: {
			draft: number;
			publish: number;
			trash: number;
		};
	};
}

/* Error Responses */

export interface BearerTokenErrorResponse {
	success: false;
	data: {
		errors: [
			{
				code: string;
				message: string;
			},
		];
	};
}

export interface ErrorResponse {
	error: string;
	message: string;
}
