import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory, createRouter } from '@tanstack/react-router';
import { render } from '@testing-library/react';
import nock from 'nock';
import { beforeEach, vi } from 'vitest';
import { ColorSchemeProvider } from 'calypso/lib/color-scheme/query-provider';
import { AnalyticsProvider } from '../app/analytics';
import { AUTH_QUERY_KEY, AuthContext } from '../app/auth';
import { APP_CONTEXT_DEFAULT_CONFIG, AppProvider } from '../app/context';
import { createRouteTree } from '../app/router';
import { defaultUser, queryClient } from '.';
import type { AppConfig } from '../app/context';
import type {
	Domain,
	EmailAccount,
	Purchase,
	Site,
	SiteMediaStorage,
	User,
	UserSettings,
} from '@automattic/api-core';
import type { RenderOptions } from '@testing-library/react';

const defaultConfig: AppConfig = {
	...APP_CONTEXT_DEFAULT_CONFIG,
	supports: {
		...APP_CONTEXT_DEFAULT_CONFIG.supports,
		sites: true,
		domains: true,
		plugins: true,
		emails: true,
		reader: true,
		me: {
			billing: { monetizeSubscriptions: true },
			security: { sshKey: true },
			apps: true,
		},
		colorScheme: true,
		darkMode: true,
	},
};

vi.mock( '@automattic/calypso-config', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@automattic/calypso-config' ) >() ),
	serverEnvId: 'dashboard-development',
} ) );

queryClient.setDefaultOptions( {
	queries: { ...queryClient.getDefaultOptions().queries, retry: false },
} );

beforeEach( () => {
	window.localStorage.clear();
} );

/**
 * Replies to the requests that the routes above the pages make. nock uses the first mock that
 * matches, so a test can mock any of these itself before it renders.
 */
function mockParentRoutes() {
	// The root route.
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( '/rest/v1.2/me/sites' )
		.query( ( query ) => query.fields === 'jetpack,URL' )
		.reply( 200, { sites: [] } );
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( '/rest/v1.1/me/preferences' )
		.query( true )
		.reply( 200, { calypso_preferences: {} } );

	// The site route.
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( /^\/wpcom\/v2\/sites\/\d+\/admin-menu\/$/ )
		.query( true )
		.reply( 200, [] );
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( /^\/wpcom\/v2\/sites\/\d+\/admin-bar$/ )
		.query( true )
		.reply( 200, { nodes: [] } );
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( '/rest/v1.2/upgrades' )
		.query( ( query ) => 'site' in query )
		.reply( 200, [] );
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( /^\/wpcom\/v2\/sites\/\d+\/atomic\/transfers\/latest$/ )
		.query( true )
		.reply( 404, { code: 'no_transfer', message: 'The site was never transferred.' } );

	// The site settings route.
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( /^\/rest\/v1.4\/sites\/\d+\/plans$/ )
		.query( true )
		.reply( 200, {
			plans: { 1: { current_plan: true, original_price: { amount: 0 }, cost_overrides: [] } },
		} );

	// The domain routes.
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( '/rest/v1.2/all-domains' )
		.query( true )
		.reply( 200, { domains: [] } );

	// The account routes.
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( '/rest/v1.1/me/two-step' )
		.query( true )
		.reply( 200, { two_step_reauthorization_required: false } );
}

interface RenderRouteOptions {
	user?: User;
	/** Overrides what the app supports, which decides the routes it has. */
	supports?: Partial< AppConfig[ 'supports' ] >;
	onCaughtError?: RenderOptions[ 'onCaughtError' ];
}

// Route tests import these from here, not from `test-utils`: importing `test-utils` first loads
// `@automattic/calypso-config` before the mock above.
export { defaultUser, queryClient };

export function renderRoute(
	url: string,
	{ user = defaultUser, supports, onCaughtError }: RenderRouteOptions = {}
) {
	const config = { ...defaultConfig, supports: { ...defaultConfig.supports, ...supports } };
	queryClient.setQueryData( AUTH_QUERY_KEY, user );
	mockParentRoutes();

	const router = createRouter( {
		routeTree: createRouteTree( config ),
		history: createMemoryHistory( { initialEntries: [ url ] } ),
		context: { config },
	} );

	const result = render(
		<QueryClientProvider client={ queryClient }>
			<AppProvider config={ config }>
				<AnalyticsProvider client={ { recordTracksEvent: vi.fn(), recordPageView: vi.fn() } }>
					<AuthContext.Provider value={ { user, logout: vi.fn() } }>
						<ColorSchemeProvider enabled={ config.supports.colorScheme }>
							<RouterProvider router={ router } />
						</ColorSchemeProvider>
					</AuthContext.Provider>
				</AnalyticsProvider>
			</AppProvider>
		</QueryClientProvider>,
		{ onCaughtError }
	);

	return { ...result, router };
}

export const testSite = {
	ID: 1,
	name: 'Test Site',
	slug: 'test-site.wordpress.com',
	URL: 'https://test-site.wordpress.com',
	site_migration: {},
	capabilities: { manage_options: true },
	plan: { features: { active: [] } },
} as unknown as Site;

export function mockSite( site: Site = testSite ) {
	for ( const idOrSlug of [ site.ID, site.slug ] ) {
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/rest/v1.1/sites/${ idOrSlug }` )
			.query( true )
			.reply( 200, site );
	}
}

export function mockMediaStorage(
	site: Site = testSite,
	mediaStorage: Partial< SiteMediaStorage > = {}
) {
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( `/rest/v1.1/sites/${ site.ID }/media-storage` )
		.query( true )
		.reply( 200, {
			max_storage_bytes: 1000,
			max_storage_bytes_from_add_ons: 0,
			storage_used_bytes: 100,
			...mediaStorage,
		} );
}

/** Replies to the requests of the site overview, which other site pages redirect to. */
export function mockSiteOverview( site: Site = testSite ) {
	mockMediaStorage( site );

	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( `/wpcom/v2/sites/${ site.ID }/activity` )
		.query( true )
		.reply( 200, { current: { orderedItems: [] } } );
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( `/wpcom/v2/sites/${ site.ID }/hosting/metrics` )
		.query( true )
		.reply( 200, { data: { periods: [] } } );
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( `/wpcom/v2/agency/blog/${ site.ID }` )
		.query( true )
		.reply( 404, { code: 'not_found', message: 'The site has no agency.' } );
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( '/wpcom/v2/wow-funnel/pending' )
		.query( true )
		.reply( 200, { pending: false } );
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( '/rest/v1.1/domains/suggestions' )
		.query( true )
		.reply( 200, [] );
}

export function mockSites( sites: Site[] = [ testSite ] ) {
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( '/rest/v1.2/me/sites' )
		.query( ( query ) => query.fields !== 'jetpack,URL' )
		.reply( 200, { sites } );
}

export function mockSiteSettings( site: Site = testSite ) {
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( `/rest/v1.4/sites/${ site.ID }/settings` )
		.query( true )
		.reply( 200, { settings: {} } );
}

export function mockPreferences( preferences: Record< string, unknown > = {} ) {
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( '/rest/v1.1/me/preferences' )
		.query( true )
		.reply( 200, { calypso_preferences: preferences } );
}

/** Replies to the check for whether the user is an Automattician, which some pages make. */
export function mockTeams( teams: { slug: string }[] = [] ) {
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( '/rest/v1.2/read/teams' )
		.query( true )
		.reply( 200, { number: teams.length, teams } );
}

export function mockSmsCountryCodes() {
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( '/rest/v1.1/meta/sms-country-codes/' )
		.query( true )
		.reply( 200, [
			{ code: 'US', country_name: 'United States', name: 'United States', numeric_code: '+1' },
		] );
}

export function mockSupportedCountries() {
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( '/rest/v1.1/domains/supported-countries' )
		.query( true )
		.reply( 200, [] );
}

export const testDomain = {
	domain: 'example.com',
	blog_id: testSite.ID,
	owner: 'testuser',
	subtype: { id: 'domain_registration', label: 'Domain Registration' },
	current_user_is_owner: true,
	can_manage_dns_records: true,
	can_manage_name_servers: true,
	can_update_contact_info: true,
	can_transfer_to_any_user: true,
	can_transfer_to_other_site: true,
	whois_update_unmodifiable_fields: [],
} as unknown as Domain;

export function mockDomain( domain: Domain = testDomain ) {
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( `/rest/v1.2/domain-details/${ domain.domain }/` )
		.query( true )
		.reply( 200, domain );
}

export function mockMailboxAccounts( accounts: EmailAccount[] = [] ) {
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get(
			`/wpcom/v2/sites/${ testDomain.blog_id }/emails/accounts/${ testDomain.domain }/mailboxes`
		)
		.query( true )
		.reply( 200, { accounts } );
}

export function mockUserSettings( settings: Partial< UserSettings > = {} ) {
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( '/rest/v1.1/me/settings' )
		.query( true )
		.reply( 200, {
			user_login: defaultUser.username,
			display_name: 'Test User',
			user_email: defaultUser.email,
			language: 'en',
			...settings,
		} );
}

export const testPurchase = {
	ID: 123,
	blog_id: testSite.ID,
	site_slug: testSite.slug,
	domain: testSite.slug,
	user_id: defaultUser.ID,
	product_id: 1003,
	product_name: 'WordPress.com Premium',
	product_slug: 'value_bundle',
	product_type: 'bundle',
	bill_period_days: 365,
	is_plan: true,
	is_cancelable: true,
	is_removable: true,
	is_attached_to_holding_site: false,
	can_disable_auto_renew: true,
	is_auto_renew_enabled: true,
	subscription_status: 'active',
	currency_code: 'USD',
	expiry_date: '2027-04-06T00:00:00+00:00',
	expiry_status: 'auto-renewing',
} as unknown as Purchase;

export function mockPurchase( purchase: Purchase = testPurchase ) {
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( `/rest/v1.2/upgrades/${ purchase.ID }` )
		.query( true )
		.reply( 200, purchase );
}

/** Replies to the request for all the user's purchases, which the site route's request is not. */
export function mockPurchases( purchases: Purchase[] = [] ) {
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( '/rest/v1.2/upgrades' )
		.query( ( query ) => ! query.site && ! query.type )
		.reply( 200, purchases );
}
