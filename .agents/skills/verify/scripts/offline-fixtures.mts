/**
 * The made-up WordPress.com account `browse.cjs --offline` serves in place of the API: one user
 * with a Simple and an Atomic site. It covers what the dashboard reads on every screen; stub the
 * rest with `--stub`, which gets these as `data` when a route here matches.
 *
 * Each fixture is typed as the response its `@automattic/api-core` fetcher reads, so
 * `yarn tsc --build .agents/skills/verify/scripts` catches a fixture in the wrong shape. Node
 * runs this file by stripping its types: use only syntax that can be erased, e.g. no enums.
 */
import type {
	ActivityLogsData,
	AdminBarResponse,
	AdminMenuResponse,
	AtomicTransfer,
	DomainSuggestion,
	DomainSummary,
	FetchPaginatedSitesResponse,
	JetpackConnectionHealth,
	RawPurchase,
	ReaderTeam,
	Site,
	SiteActivityLog,
	SiteContextualPlan,
	SiteEnvironmentInfo,
	SiteHostingMetrics,
	SiteMediaStorage,
	SiteScan,
	SitePerformancePage,
	StagingSite,
	User,
	UserPreferences,
	UserSettings,
} from '@automattic/api-core';
import type { ResponseCart } from '@automattic/shopping-cart';

export const USER_ID = 1000001;
export const SIMPLE_SITE_ID = 2000001;
export const ATOMIC_SITE_ID = 2000002;

const ERROR = Symbol( 'error' );

interface ApiError {
	[ ERROR ]: true;
	status: number;
	code: string;
	message: string;
	data: unknown;
}

/**
 * An error the API answers with, e.g. a 403 for a read a Simple site isn't allowed. `data` is
 * the error's `data` outside REST v1, which most errors set to `{ status }`.
 */
function apiError(
	status: number,
	code: string,
	message: string,
	data: unknown = { status }
): ApiError {
	return { [ ERROR ]: true, status, code, message, data };
}

const user = {
	ID: USER_ID,
	abtests: {},
	atomic_site_count: 1,
	atomic_visible_site_count: 1,
	avatar_URL: '',
	date: '2020-01-01T00:00:00+00:00',
	display_name: 'Offline User',
	email: 'offline-user@example.com',
	email_verified: true,
	had_hosting_trial: false,
	has_unseen_notes: false,
	i18n_empathy_mode: false,
	is_subscription_only: false,
	is_valid_google_apps_country: true,
	jetpack_site_count: 0,
	jetpack_visible_site_count: 0,
	language: 'en',
	lasagna_jwt: '',
	locale_variant: '',
	logout_URL: 'https://wordpress.com/wp-login.php?action=logout',
	meta: { links: {}, data: { flags: { active_flags: [] } } },
	newest_note_type: '',
	phone_account: false,
	primary_blog: SIMPLE_SITE_ID,
	primary_blog_is_jetpack: false,
	primary_blog_url: 'https://offlinesimple.wordpress.com',
	profile_URL: 'https://gravatar.com/offlineuser',
	site_count: 2,
	social_login_connections: [],
	two_step_enabled: false,
	use_fallback_for_incomplete_languages: false,
	user_ip_country_code: 'US',
	username: 'offlineuser',
	verified: true,
	visible_site_count: 2,
} satisfies User;

const userSettings = {
	advertising_targeting_opt_out: false,
	avatar_URL: '',
	description: '',
	first_name: 'Offline',
	last_name: 'User',
	display_name: user.display_name,
	password: '',
	is_passwordless_user: false,
	tracks_opt_out: true,
	user_email: user.email,
	user_login: user.username,
	user_URL: '',
	// Seconds. Recent, or the dashboard welcomes the user back after a long absence.
	last_admin_activity_timestamp: Math.floor( Date.now() / 1000 ),
	language: 'en',
	two_step_app_enabled: false,
	two_step_backup_codes_printed: false,
	two_step_enabled: false,
	two_step_enhanced_security: false,
	two_step_enhanced_security_forced: false,
	two_step_security_key_enabled: false,
	two_step_sms_country: '',
	two_step_sms_enabled: false,
	two_step_sms_phone_number: '',
	subscription_delivery_email_default: 'instantly',
	subscription_delivery_mail_option: 'html',
	subscription_delivery_day: 1,
	subscription_delivery_hour: 8,
	subscription_delivery_jabber_default: false,
	p2_disable_autofollow_on_comment: false,
	primary_site_ID: SIMPLE_SITE_ID,
} satisfies UserSettings;

// The capabilities and plan features the API reports for a site on each plan, as read from
// the E2E test accounts' sites.
const capabilities = {
	edit_pages: true,
	edit_posts: true,
	edit_others_posts: true,
	edit_others_pages: true,
	delete_posts: true,
	delete_others_posts: true,
	edit_theme_options: true,
	edit_users: true,
	list_users: true,
	manage_categories: true,
	manage_options: true,
	moderate_comments: true,
	activate_wordads: true,
	promote_users: true,
	publish_posts: true,
	upload_files: true,
	delete_users: true,
	remove_users: true,
	own_site: true,
	view_stats: true,
	activate_plugins: true,
	update_plugins: true,
	export: true,
	import: true,
} satisfies Record< string, boolean >;

// A Simple site can't manage users or update plugins.
const simpleCapabilities = {
	...capabilities,
	edit_users: false,
	delete_users: false,
	update_plugins: false,
};

const FREE_FEATURES = [
	'akismet',
	'donations',
	'free-blog',
	'payment-buttons',
	'paypal-payment-buttons',
	'recurring-payments',
	'social-image-auto-convert',
	'space',
	'stats-free',
	'stats-basic',
	'stats-full-history',
	'support',
	'seo-admin-ui',
];

// The Business plan on an Atomic site.
const BUSINESS_FEATURES = [
	...FREE_FEATURES,
	'ai-assistant',
	'ai-credits-wpcom-business',
	'ai-seo-enhancer',
	'ad-credit',
	'advanced-seo',
	'antispam',
	'atomic',
	'backups',
	'restore',
	'backups-self-serve',
	'big-sky',
	'blaze-credits-voucher',
	'calendly',
	'cdn',
	'search',
	'cloudflare-analytics',
	'cloudflare-cdn',
	'concierge',
	'concierge-business',
	'copy-site',
	'core/audio',
	'core/cover',
	'core/video',
	'credit-vouchers',
	'custom-design',
	'custom-domain',
	'domain-mapping',
	'edge-rules',
	'edit-plugins',
	'edit-themes',
	'email-forwards-extended-limit',
	'field-file',
	'form-conditional-logic',
	'form-integrations',
	'form-webhooks',
	'full-activity-log',
	'github-deployments',
	'global-styles',
	'google-analytics',
	'google-my-business',
	'install-plugins',
	'install-purchased-plugins',
	'install-themes',
	'jetpack-dashboard',
	'list-installed-plugins',
	'live_support',
	'logs',
	'mailpoet-business',
	'manage-plugins',
	'monitoring',
	'multistep-form',
	'no-adverts/no-adverts.php',
	'no-wpcom-branding',
	'opentable',
	'options-permalink',
	'payments',
	'performance',
	'podcasting',
	'posts-to-podcast-tier-1',
	'posts-to-podcast-tier-2',
	'posts-to-podcast-tier-3',
	'premium-content/container',
	'personal-themes',
	'premium-themes',
	'partner-themes',
	'community-themes',
	'woocommerce-themes',
	'sensei-themes',
	'priority_support',
	'private_whois',
	'real-time-backups',
	'real-time-collaboration',
	'republicize',
	'scan',
	'scan-managed',
	'scan-self-serve',
	'scheduled-updates',
	'security-settings',
	'seo-preview-tools',
	'send-a-message',
	'set-primary-custom-domain',
	'sftp',
	'ssh',
	'simple-payments',
	'site-builder-site-logo',
	'site-builder-store',
	'site-preview-links',
	'social-enhanced-publishing',
	'social-image-generator',
	'social-message-templates',
	'space-upgraded-storage',
	'staging-sites',
	'stats-paid',
	'stats-commercial',
	'studio-sync',
	'subscribe-form-rules',
	'subscriber-unlimited-imports',
	'subscription-gifting',
	'titan_mail_1year_trial',
	'upgraded_upload_filetypes',
	'upload-audio-files',
	'upload-plugins',
	'upload-themes',
	'upload-video-files',
	'video-hosting',
	'videopress',
	'videopress/video',
	'whatsapp-button',
	'woop',
	'wordads',
	'wordads-jetpack',
];

function site( ID: number, slug: string, name: string, atomic: boolean ): Site {
	return {
		ID,
		slug,
		name,
		URL: `https://${ slug }`,
		feed_ID: ID + 1,
		feed_URL: `https://${ slug }/feed`,
		subscribers_count: 3,
		plan: atomic
			? {
					product_id: 1008,
					product_slug: 'business-bundle',
					product_name: 'WordPress.com Business',
					product_name_short: 'Business',
					product_name_en: 'Business',
					expired: false,
					is_free: false,
					user_is_owner: true,
					billing_period: 'Yearly',
					features: { active: BUSINESS_FEATURES },
				}
			: {
					product_id: 1,
					product_slug: 'free_plan',
					product_name: 'WordPress.com Free',
					product_name_short: 'Free',
					product_name_en: 'Free',
					expired: false,
					is_free: true,
					// A Free plan has no subscription to own.
					user_is_owner: false,
					features: { active: FREE_FEATURES },
				},
		capabilities: atomic ? capabilities : simpleCapabilities,
		options: {
			admin_url: `https://${ slug }/wp-admin/`,
			created_at: '2024-01-01T00:00:00+00:00',
			software_version: '6.9',
			unmapped_url: `https://${ slug }`,
			is_domain_only: false,
			is_mapped_domain: false,
			is_redirect: false,
			wpcom_admin_interface: atomic ? 'wp-admin' : 'calypso',
		},
		is_a4a_dev_site: false,
		is_a8c: false,
		is_deleted: false,
		is_coming_soon: false,
		is_private: false,
		is_wpcom_atomic: atomic,
		is_wpcom_staging_site: false,
		is_vip: false,
		lang: 'en',
		launch_status: 'launched',
		site_migration: { in_progress: false, is_complete: false },
		site_owner: USER_ID,
		jetpack: atomic,
		jetpack_connection: atomic,
		jetpack_modules: atomic ? [] : null,
		hosting_provider_guess: 'automattic',
		was_ecommerce_trial: false,
		was_migration_trial: false,
		was_hosting_trial: false,
		was_upgraded_from_trial: false,
		is_multisite: false,
		atomic_email_block: null,
	};
}

const sites = [
	site( SIMPLE_SITE_ID, 'offlinesimple.wordpress.com', 'Offline Simple', false ),
	site( ATOMIC_SITE_ID, 'offlineatomic.wpcomstaging.com', 'Offline Atomic', true ),
];

function findSite( idOrSlug: string ) {
	return sites.find( ( { ID, slug } ) => String( ID ) === idOrSlug || slug === idOrSlug );
}

function unknownSite() {
	return apiError( 404, 'unknown_blog', 'Unknown blog' );
}

function sitePlan( { plan }: Site ): SiteContextualPlan {
	return {
		formatted_original_price: '$0',
		original_price: { amount: 0, currency: 'USD' },
		raw_price: 0,
		raw_price_integer: 0,
		formatted_price: '$0',
		raw_discount: 0,
		raw_discount_integer: 0,
		formatted_discount: '$0',
		currency_code: 'USD',
		product_id: plan?.product_id ?? 1,
		product_slug: plan?.product_slug ?? 'free_plan',
		product_name: plan?.product_name_en ?? 'Free',
		discount_reason: null,
		cost_overrides: [],
		is_domain_upgrade: false,
		current_plan: true,
		// A Free plan has no subscription, so no owner.
		user_is_owner: plan?.is_free ? null : true,
		has_domain_credit: false,
	};
}

function emptyCart( blogId: number ): ResponseCart {
	return {
		blog_id: blogId,
		cart_key: blogId,
		products: [],
		total_tax: '0',
		total_tax_integer: 0,
		total_tax_breakdown: [],
		total_cost: 0,
		total_cost_integer: 0,
		coupon_savings_total_integer: 0,
		sub_total_with_taxes_integer: 0,
		sub_total_integer: 0,
		credits_integer: 0,
		currency: 'USD',
		allowed_payment_methods: [],
		coupon: '',
		is_coupon_applied: false,
		has_auto_renew_coupon_been_automatically_applied: false,
		locale: 'en',
		is_signup: false,
		messages: { errors: [], success: [] },
		cart_generated_at_timestamp: 0,
		tax: { location: {}, display_taxes: false },
		next_domain_is_free: false,
		next_domain_condition: '',
	};
}

type Reply = unknown;
type Route = [
	method: 'GET',
	pattern: RegExp,
	reply: ( match: RegExpMatchArray, url: URL ) => Reply,
];

// Reads that every screen makes, or every site screen. Routes typed `unknown` have no type in
// `@automattic/api-core` to check against.
const routes: Route[] = [
	[ 'GET', /^\/rest\/v1\.1\/me$/, () => user ],
	[
		'GET',
		/^\/rest\/v1\.1\/me\/preferences$/,
		() => ( { calypso_preferences: {} } ) satisfies { calypso_preferences: UserPreferences },
	],
	[ 'GET', /^\/rest\/v1\.1\/me\/settings$/, () => userSettings ],
	[
		'GET',
		/^\/wpcom\/v2\/store-sandbox\/status$/,
		() => ( { sandbox_status: false, is_editable: true, reason_not_editable: '' } ),
	],
	[
		'GET',
		/^\/wpcom\/v2\/dashboard\/admin-bar$/,
		() => ( { nodes: [] } ) satisfies AdminBarResponse,
	],
	[
		'GET',
		/^\/rest\/v1\.([23])\/me\/sites$/,
		( [ , version ], url ) => {
			const filters = url.searchParams.get( 'filters' )?.split( ',' );
			const matching = filters
				? sites.filter( ( { jetpack } ) => filters.includes( 'jetpack' ) && jetpack )
				: sites;
			// Only v1.3 pages the list, and only it sends `total`.
			return version === '3'
				? ( { sites: matching, total: matching.length } satisfies FetchPaginatedSitesResponse )
				: { sites: matching };
		},
	],
	[
		'GET',
		/^\/rest\/v1\.[12]\/sites\/([^/]+)$/,
		( [ , idOrSlug ] ) => findSite( idOrSlug ) ?? unknownSite(),
	],
	[
		'GET',
		/^\/rest\/v1\.2\/read\/teams$/,
		() => ( { number: 0, teams: [] } ) satisfies { number: number; teams: ReaderTeam[] },
	],
	[ 'GET', /^\/rest\/v1\.2\/upgrades$/, () => [] satisfies RawPurchase[] ],
	[ 'GET', /^\/rest\/v1\.1\/notifications\/$/, () => ( { notes: [], last_seen_time: '0' } ) ],
	[ 'GET', /^\/rest\/v1\.1\/pinghub\/wpcom\/me\/newest-note-data$/, () => ( {} ) ],
	[
		'GET',
		/^\/rest\/v1\.2\/all-domains$/,
		() => ( { domains: [] } ) satisfies { domains: DomainSummary[] },
	],
	[ 'GET', /^\/rest\/v1\.1\/domains\/suggestions$/, () => [] satisfies DomainSuggestion[] ],

	[ 'GET', /^\/wpcom\/v2\/sites\/\d+\/admin-menu\/$/, () => [] satisfies AdminMenuResponse ],
	[
		'GET',
		/^\/wpcom\/v2\/sites\/\d+\/admin-bar$/,
		() => ( { nodes: [] } ) satisfies AdminBarResponse,
	],
	[
		'GET',
		/^\/rest\/v1\.1\/sites\/\d+\/media-storage$/,
		() =>
			( {
				max_storage_bytes_from_add_ons: 0,
				max_storage_bytes: 1073741824,
				storage_used_bytes: 104857600,
			} ) satisfies SiteMediaStorage,
	],
	[
		'GET',
		/^\/wpcom\/v2\/sites\/(\d+)\/atomic\/transfers\/latest$/,
		( [ , siteId ] ) => {
			const found = findSite( siteId );
			if ( ! found?.is_wpcom_atomic ) {
				return apiError( 404, 'no_transfer', 'No transfer found for this site.' );
			}
			return {
				atomic_transfer_id: 1,
				blog_id: found.ID,
				status: 'completed',
				created_at: '2024-01-01 00:00:00',
				is_stuck: false,
				is_stuck_reset: false,
				in_lossless_revert: false,
			} satisfies AtomicTransfer;
		},
	],
	[ 'GET', /^\/wpcom\/v2\/sites\/\d+\/staging-site$/, () => [] satisfies StagingSite[] ],
	[
		'GET',
		/^\/wpcom\/v2\/sites\/(\d+)\/staging-site\/sync-state$/,
		( [ , siteId ] ) =>
			findSite( siteId )?.is_wpcom_atomic
				? apiError( 404, 'no_staging_sites', 'No staging sites found for this site.' )
				: apiError(
						403,
						'rest_cannot_view',
						'Your client is not permitted to access this resource.'
					),
	],
	[ 'GET', /^\/wp\/v2\/sites\/\d+\/themes$/, () => [] ],
	[
		'GET',
		/^\/rest\/v1\.4\/sites\/(\d+)\/plans$/,
		( [ , siteId ] ) => {
			const found = findSite( siteId );
			if ( ! found ) {
				return unknownSite();
			}
			const plan = sitePlan( found );
			return { plans: { [ plan.product_id ]: plan } } satisfies {
				plans: Record< string, SiteContextualPlan >;
			};
		},
	],
	[
		'GET',
		/^\/wpcom\/v2\/sites\/\d+\/activity$/,
		// The raw response that fetchSiteActivityLog() turns into ActivityLogsData. The API sends
		// no `pages`, though the fetcher reads one.
		( match, url ) =>
			( {
				'@context': 'https://www.w3.org/ns/activitystreams',
				summary: 'Activity log',
				type: 'OrderedCollection',
				totalItems: 0,
				page: 1,
				totalPages: 0,
				itemsPerPage: Number( url.searchParams.get( 'number' ) ?? 20 ),
				current: { orderedItems: [] },
			} ) satisfies { current: { orderedItems: SiteActivityLog[] } } & Omit<
				ActivityLogsData,
				'activityLogs' | 'pages'
			> &
				Record< string, unknown >,
	],
	[
		'GET',
		/^\/wp\/v2\/sites\/(\d+)\/wp-abilities\/v1\/abilities\/core\/get-environment-info\/run$/,
		( [ , siteId ] ) =>
			findSite( siteId )?.is_wpcom_atomic
				? ( {
						environment: 'production',
						php_version: '8.3',
						db_server_info: '10.11',
						wp_version: '6.9',
					} satisfies SiteEnvironmentInfo )
				: apiError(
						403,
						'rest_ability_cannot_execute',
						'Sorry, you are not allowed to execute this ability.'
					),
	],
	[
		'GET',
		/^\/rest\/v1\.1\/me\/shopping-cart\/(\d+)$/,
		( [ , blogId ] ) => emptyCart( Number( blogId ) ),
	],

	// What the overview of a site with hosting features (the Atomic one) reads.
	[
		'GET',
		/^\/wpcom\/v2\/sites\/\d+\/jetpack-connection-health$/,
		() => ( { is_healthy: true } ) satisfies JetpackConnectionHealth,
	],
	[ 'GET', /^\/wpcom\/v2\/sites\/\d+\/hosting\/php-version$/, () => '8.3' ],
	[
		'GET',
		/^\/wpcom\/v2\/sites\/\d+\/hosting\/metrics$/,
		( match, url ) =>
			( {
				message: 'OK',
				data: {
					_meta: {
						start: Number( url.searchParams.get( 'start' ) ?? 0 ),
						end: Number( url.searchParams.get( 'end' ) ?? 0 ),
						resolution: 21600,
						took: 0,
						metric: url.searchParams.get( 'metric' ) ?? '',
						dimension: 'http_host',
					},
					periods: [],
				},
			} ) satisfies SiteHostingMetrics,
	],
	[
		'GET',
		/^\/wpcom\/v2\/sites\/(\d+)\/site-profiler\/pages$/,
		( [ , siteId ] ) =>
			[
				{
					id: '0',
					link: findSite( siteId )?.URL ?? '',
					title: { rendered: 'Home' },
					wpcom_performance_report_hash: '',
				},
			] satisfies SitePerformancePage[],
	],
	[
		'GET',
		/^\/wpcom\/v2\/sites\/\d+\/scan$/,
		// The API sends no `current` while the scan is idle, though `SiteScan` requires one.
		() =>
			( {
				state: 'idle',
				threats: [],
				has_cloud: true,
				most_recent: {
					is_initial: false,
					timestamp: '2026-01-01T00:00:00+00:00',
					duration: 37,
					progress: 100,
					error: false,
				},
			} ) satisfies Omit< SiteScan, 'current' >,
	],
	// A site that isn't an agency client.
	[
		'GET',
		/^\/wpcom\/v2\/agency\/blog\/\d+$/,
		() => apiError( 500, 'partner_for_blog_not_found', 'Partner for blog not found.', null ),
	],

	// Every experiment is in control: stub this to show a variation.
	[
		'GET',
		/^\/wpcom\/v2\/experiments\/[^/]+\/assignments\/[^/]+$/,
		( match, url ) => ( {
			variations: { [ url.searchParams.get( 'experiment_name' ) ?? '' ]: null },
			ttl: 3600,
		} ),
	],
];

export interface FixtureResponse {
	status: number;
	data: unknown;
}

/**
 * Returns the fixture response for a read from public-api.wordpress.com, or undefined when no
 * route matches. An error comes in the shape of its API: `{ error, message }` from REST v1,
 * `{ code, message, data }` from the others.
 */
export function read( request: { method(): string; url(): string } ): FixtureResponse | undefined {
	const url = new URL( request.url() );
	for ( const [ method, pattern, reply ] of routes ) {
		const match = request.method() === method ? url.pathname.match( pattern ) : null;
		if ( ! match ) {
			continue;
		}
		const data = reply( match, url );
		if ( data && typeof data === 'object' && ERROR in data ) {
			const error = data as ApiError;
			return {
				status: error.status,
				data: url.pathname.startsWith( '/rest/' )
					? { error: error.code, message: error.message }
					: { code: error.code, message: error.message, data: error.data },
			};
		}
		return { status: 200, data: structuredClone( data ) };
	}
	return undefined;
}
