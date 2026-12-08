import { queryClient } from '@automattic/api-queries';
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory, createRouter } from '@tanstack/react-router';
import { render } from '@testing-library/react';
import nock from 'nock';
import { beforeEach, vi } from 'vitest';
import { ColorSchemeProvider } from 'calypso/lib/color-scheme/query-provider';
import { AnalyticsProvider } from '../../../app/analytics';
import { AUTH_QUERY_KEY, AuthContext } from '../../../app/auth';
import { APP_CONTEXT_DEFAULT_CONFIG, AppProvider } from '../../../app/context';
import { createRouteTree } from '../../../app/router';
import { defaultUser } from '../../../test-utils';
import type { AppConfig } from '../../../app/context';
import type {
	Domain,
	Purchase,
	Site,
	SiteMediaStorage,
	User,
	UserSettings,
} from '@automattic/api-core';
import type { RenderOptions } from '@testing-library/react';

const config: AppConfig = {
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
	queryClient.clear();
} );

interface RenderRouteOptions {
	user?: User;
	onCaughtError?: RenderOptions[ 'onCaughtError' ];
}

export function renderRoute(
	url: string,
	{ user = defaultUser, onCaughtError }: RenderRouteOptions = {}
) {
	queryClient.setQueryData( AUTH_QUERY_KEY, user );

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
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( `/rest/v1.1/sites/${ site.slug }` )
		.query( true )
		.reply( 200, site );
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
