export type UserFlags = 'calypso_allow_nonprimary_domains_without_plan';

export interface SocialLoginConnection {
	service: string;
	service_user_email: string;
	service_user_id: string;
}

export interface UserMetaData {
	links: Partial< Record< 'self' | 'help' | 'site' | 'flags', string > >;
	data: {
		flags?: {
			active_flags: string[];
		};
	};
}

export interface User {
	ID: number;
	abtests: Record< string, string >;
	atomic_site_count: number;
	atomic_visible_site_count: number;
	avatar_URL?: string;
	date: string;
	display_name: string;
	email: string;
	email_bouncing?: boolean;
	email_verified: boolean;
	had_hosting_trial: boolean;
	has_jetpack_partner_access?: boolean;
	has_unseen_notes: boolean;
	i18n_empathy_mode: boolean;
	is_google_domain_owner?: boolean;
	is_subscription_only: boolean;
	is_valid_google_apps_country: boolean;
	jetpack_partner_types?: string[];
	jetpack_site_count?: number;
	jetpack_visible_site_count?: number;
	language: string;
	lasagna_jwt: string;
	locale_variant: string;
	logout_URL: string;
	meta: UserMetaData;
	newest_note_type: string;
	phone_account: boolean;
	primary_blog: number;
	primary_blog_is_jetpack: boolean;
	primary_blog_url: string;
	profile_URL: string;
	recovery_email_matches_account_email?: boolean;
	two_step_enabled?: boolean;
	site_count: number;
	social_login_connections: SocialLoginConnection[];
	use_fallback_for_incomplete_languages: boolean;
	user_ip_country_code: string;
	username: string;
	verified: boolean;
	visible_site_count: number;

	/**
	 * The bootstraped user's primary site slug.
	 * @deprecated Use `primary_blog_url` instead.
	 */
	primarySiteSlug?: string;

	/**
	 * The bootstraped user's locale slug, e.g. `es`.
	 * @deprecated Use `language` instead.
	 */
	localeSlug?: string;

	/**
	 * The bootstrapped user's locale variant, e.g. `es-mx`.
	 * @deprecated Use `locale_variant` instead.
	 */
	localeVariant?: string;

	/**
	 * Whether the user was bootstrapped (injected server-side).
	 */
	bootstrapped?: boolean;
}

export interface TwoStep {
	two_step_reauthorization_required: boolean;
}

export interface LogoutUserArgs {
	logout_nonce: string;
	redirect_to?: string;
	client_id: string;
	client_secret: string;
}

export interface LogoutUserResponse {
	redirect_to?: string;
}

/**
 * The body for `/users/new`. Each signup flow (checkout, signup, invites,
 * Jetpack Connect) sends a different subset of the optional fields.
 */
export interface NewUserRequest {
	client_id: string;
	client_secret: string;
	email?: string;
	username?: string;
	password?: string;
	is_passwordless?: boolean;
	validate?: boolean;
	locale?: string;
	signup_flow_name?: string;
	send_verification_email?: boolean;
	anon_id?: string;
	tos?: {
		path: string;
		locale: string;
		viewport: string;
	};
	extra?: {
		username_hint?: string;
	};
	new_site_params?: Record< string, unknown >;
	should_create_site?: boolean;
	'g-recaptcha-error'?: string;
	'g-recaptcha-response'?: string;
	blackbox_session_id?: string;
}

export interface NewUserResponse {
	success: boolean;
	bearer_token?: string;
	username?: string;
	blog_details?: {
		blogid?: string;
	};
}

export type SignupValidationResponse = {
	success: boolean;
	messages?: {
		first_name?: string[];
		last_name?: string[];
		/** Keyed by error code, for example `taken`. */
		email?: Record< string, string >;
		username?: string[];
		password?: string[];
	};
};

export interface ValidateSignupUserParams {
	email: string;
	locale?: string;
	is_from_registrationless_checkout?: boolean;
}

export interface WebSession {
	login_at: string | null;
	expires_at: string;
	active: boolean;
	ip: string | null;
	region: string | null;
	country_code: string | null;
	device: {
		platform: string | null;
		browser: string | null;
		version: string | null;
	};
}
