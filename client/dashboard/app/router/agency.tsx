import { DotcomFeatures, HostingFeatures } from '@automattic/api-core';
import {
	activeAgencyQuery,
	agencyAnnouncementsQuery,
	agencyDevSiteLicenseQuery,
	agencyEnablementResourcesQuery,
	agencyLeadMatchingQuery,
	agencyProductsQuery,
	agencyQuery,
	agencySiteQuery,
	agencySitesWithPluginsQuery,
	agencyWooPaymentsDataQuery,
	bigSkyPluginQuery,
	codeDeploymentQuery,
	codeDeploymentsQuery,
	domainsQuery,
	githubInstallationsQuery,
	mcpSettingsQuery,
	agencyPendingSitesQuery,
	productsQuery,
	queryClient,
	rawUserPreferencesQuery,
	siteAgencyBlogQuery,
	siteApmAggregateRollingQuery,
	siteApmDetailQuery,
	siteBackupsQuery,
	siteByIdQuery,
	siteBySlugQuery,
	siteCrontabsQuery,
	siteEdgeRuleCatalogQuery,
	siteEdgeRulesQuery,
	siteCurrentPlanQuery,
	siteDefensiveModeSettingsQuery,
	siteEdgeCacheStatusQuery,
	siteJetpackModulesQuery,
	siteJetpackSettingsQuery,
	sitePHPVersionQuery,
	sitePerformancePagesQuery,
	sitePostByEmailSettingsQuery,
	sitePreviewLinksQuery,
	sitePrimaryDataCenterQuery,
	siteRedirectQuery,
	siteScanQuery,
	siteSettingsQuery,
	siteSftpUsersQuery,
	siteSshAccessStatusQuery,
	siteStaticFile404SettingQuery,
	siteWordPressPrereleaseQuery,
	siteWordPressTrackVersionsQuery,
	siteWordPressVersionQuery,
	referralsQuery,
	referralCommissionPayoutQuery,
	tipaltiPayeeQuery,
	userSettingsQuery,
	wooCountryRegionsQuery,
	wooPaymentsLicensesQuery,
	WOOPAYMENTS_PLUGIN,
} from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { createRoute, createLazyRoute, notFound, Outlet } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import {
	getFeatureName as getAmplifyFeatureName,
	NEW_REPORT_ACTION as AMPLIFY_NEW_REPORT_ACTION,
} from '../../agency/amplify/constants';
import { isReferralCheckoutUrl } from '../../agency/earn/referrals/lib/referral-checkout-url';
import {
	canOpenAgencyDashboardPage,
	canSwitchAgencyDashboard,
	needsPreviousAgencyDashboard,
} from '../../agency/lib/dashboard-opt-in';
import {
	getPressableOwnershipType,
	pressableLicensesQuery,
} from '../../agency/marketplace/hosting/lib/pressable-products';
import { isAgencyApproved } from '../../agency/marketplace/is-agency-approved';
import { agencyLicensesQuery } from '../../agency/marketplace/lib/wpcom-hosting';
import {
	CRM_DOWNLOADS_SEGMENT,
	MARKETPLACE_HOSTING_REFER_SEGMENTS,
} from '../../agency/marketplace/paths';
import { hasApprovedDirectory } from '../../agency/partner-directory/lib';
import {
	PARTNER_DIRECTORY_DETAILS_SEGMENT,
	PARTNER_DIRECTORY_EXPERTISE_SEGMENT,
	PARTNER_DIRECTORY_LEAD_MATCHING_PREFERENCES_SEGMENT,
	PARTNER_DIRECTORY_LEAD_MATCHING_SEGMENT,
	PARTNER_DIRECTORY_ROUTE,
} from '../../agency/partner-directory/paths';
import { isPressableSite } from '../../agency/sites/lib';
import { isTeamMemberWithoutSiteAccess } from '../../agency/sites/site/access';
import { TEAM_ACCEPT_INVITE_ROUTE } from '../../agency/team/paths';
import {
	canViewApm,
	hasBackendAccess,
	prefetchApmAccess,
} from '../../sites/apm/utils/backend-access';
import { validateDeploymentsSearch } from '../../sites/deployments/utils/deployments-search';
import { canViewHundredYearPlanSettings } from '../../sites/hundred-year-plan/utils';
import { validatePerformanceFrontendSearch } from '../../sites/performance/utils';
import { canTransferSite } from '../../sites/site-actions/utils';
import { getSiteTypeFeatureSupports } from '../../sites/utils/type-feature-support';
import { canSwitchWordPressVersion } from '../../sites/wordpress-version/utils';
import { validateDateRangeSearch } from '../../utils/date-range-search';
import { a4aLink } from '../../utils/link';
import { hasHostingFeature, hasPlanFeature } from '../../utils/site-features';
import { getSiteDisplayName } from '../../utils/site-name';
import { AUTH_QUERY_KEY } from '../auth';
import {
	dashboardRedirect,
	redirectAsNotAllowed,
	redirectIfTwoStepReauthRequired,
} from './redirect';
import { rootRoute } from './root';
import type { HostingSection, ReferHostingType } from '../../agency/marketplace/paths';
import type { AgencySupports } from '../context';
import type { AgencyCapability, Referral, Site, User } from '@automattic/api-core';
import type { AnyRoute, StaticDataRouteOption } from '@tanstack/react-router';

/**
 * Rejects `0`, which disables the setup screen's queries and leaves it on skeletons.
 */
function parseSiteIdParam( siteId: string ): number | null {
	const parsed = Number( siteId );
	return Number.isInteger( parsed ) && parsed > 0 ? parsed : null;
}

/**
 * Any-of (OR): true when `capabilities` contains at least one required capability.
 */
export function hasAnyCapability(
	capabilities: readonly string[],
	required: AgencyCapability | AgencyCapability[]
): boolean {
	const list = Array.isArray( required ) ? required : [ required ];
	return list.some( ( capability ) => capabilities.includes( capability ) );
}

function satisfiesStaticData(
	staticData: StaticDataRouteOption | undefined,
	capabilities: readonly string[]
): boolean {
	const required = staticData?.requiresAgencyCapability;
	return ! required || hasAnyCapability( capabilities, required );
}

/**
 * True when every matched agency route's declared capability requirement is
 * satisfied. Routes without `requiresAgencyCapability` are unrestricted.
 */
export function isAllowedByCapabilities(
	matches: ReadonlyArray< { staticData?: StaticDataRouteOption } >,
	capabilities: readonly string[]
): boolean {
	return matches.every( ( match ) => satisfiesStaticData( match.staticData, capabilities ) );
}

/**
 * The same check against a route object, for surfaces that decide whether to
 * link to a route at all (the sidebar) rather than guarding a navigation to it.
 * Reading the requirement off the route keeps the menu and the guard in sync.
 */
export function isRouteAllowedByCapabilities(
	route: AnyRoute,
	capabilities: readonly string[]
): boolean {
	return satisfiesStaticData( route.options.staticData, capabilities );
}

// Pathless layout route that guards every agency route (blocks client users).
const agencyRoute = createRoute( {
	getParentRoute: () => rootRoute,
	id: 'agency',
	beforeLoad: async ( { cause, matches } ) => {
		if ( cause === 'preload' ) {
			return; // Don't redirect on hover/intent preloads.
		}

		const [ agency, activeAgency ] = await Promise.all( [
			queryClient.ensureQueryData( agencyQuery() ),
			queryClient.ensureQueryData( activeAgencyQuery() ),
		] );
		if ( agency.isClientUser ) {
			throw redirectAsNotAllowed( { to: '/client/subscriptions' } );
		}

		if ( needsPreviousAgencyDashboard( activeAgency ) ) {
			throw dashboardRedirect( { href: a4aLink( '/overview' ), reloadDocument: true } );
		}

		const capabilities = activeAgency?.user?.capabilities ?? [];
		if ( ! isAllowedByCapabilities( matches, capabilities ) ) {
			throw redirectAsNotAllowed( { to: '/overview' } );
		}
	},
} ).lazy( () =>
	import( '../../agency/layout' ).then( ( d ) =>
		createLazyRoute( 'agency' )( {
			component: d.default,
		} )
	)
);

// `/overview` – agency overview
export const agencyOverviewRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Agency Overview' ),
			},
		],
	} ),
	getParentRoute: () => agencyRoute,
	path: 'overview',
	loader: async () => {
		const agency = await queryClient.ensureQueryData( activeAgencyQuery() );
		if ( ! agency?.id ) {
			return;
		}
		// Loaded up front so News and updates doesn't push the cards below it down when
		// it arrives, or when the preferences that say which item opens arrive. It's
		// optional, so a failure leaves the module hidden, not the page.
		await Promise.all( [
			queryClient.ensureQueryData( agencyAnnouncementsQuery( agency.id ) ),
			queryClient.ensureQueryData( rawUserPreferencesQuery() ),
		] ).catch( () => undefined );
	},
} ).lazy( () =>
	import( '../../agency/overview' ).then( ( d ) =>
		createLazyRoute( 'agency-overview' )( {
			component: d.default,
		} )
	)
);

// `/tiers` – agency tiers & benefits
export const agencyTiersRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_agency_tier' },
	head: () => ( {
		meta: [
			{
				title: __( 'Agency tier' ),
			},
		],
	} ),
	getParentRoute: () => agencyRoute,
	path: 'tiers',
	loader: () => queryClient.ensureQueryData( activeAgencyQuery() ),
} ).lazy( () =>
	import( '../../agency/tiers' ).then( ( d ) =>
		createLazyRoute( 'agency-tiers' )( {
			component: d.default,
		} )
	)
);

// `/prospect-reports` – prospect-site analyses and reports.
export const agencyAmplifyRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_amplify' },
	head: () => ( { meta: [ { title: getAmplifyFeatureName() } ] } ),
	getParentRoute: () => agencyRoute,
	path: 'prospect-reports',
	// `?action=new-report` opens the New report modal, e.g. from the Tiers page.
	validateSearch: ( search ): { action?: typeof AMPLIFY_NEW_REPORT_ACTION } => ( {
		action: search.action === AMPLIFY_NEW_REPORT_ACTION ? AMPLIFY_NEW_REPORT_ACTION : undefined,
	} ),
} );

const agencyAmplifyOverviewRoute = createRoute( {
	getParentRoute: () => agencyAmplifyRoute,
	path: '/',
} ).lazy( () =>
	import( '../../agency/amplify' ).then( ( d ) =>
		createLazyRoute( 'agency-amplify' )( { component: d.default } )
	)
);

// The page used to live at `/amplify`, and its reports at `/amplify/reports`.
const agencyAmplifyLegacyRedirectRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_amplify' },
	getParentRoute: () => agencyRoute,
	path: 'amplify',
	beforeLoad: () => {
		throw dashboardRedirect( { to: '/prospect-reports' } );
	},
} );

const agencyAmplifyLegacySubpageRedirectRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_amplify' },
	getParentRoute: () => agencyRoute,
	path: 'amplify/$',
	beforeLoad: () => {
		throw dashboardRedirect( { to: '/prospect-reports' } );
	},
} );

// `/partner-directory` – layout that shows the tier upsell to agencies
// below Agency Partner
export const agencyPartnerDirectoryRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_partner_directory' },
	head: () => ( {
		meta: [
			{
				title: __( 'Partner Directories' ),
			},
		],
	} ),
	getParentRoute: () => agencyRoute,
	path: PARTNER_DIRECTORY_ROUTE,
	loader: () => queryClient.ensureQueryData( activeAgencyQuery() ),
} ).lazy( () =>
	import( '../../agency/partner-directory/layout' ).then( ( d ) =>
		createLazyRoute( 'agency-partner-directory-layout' )( {
			component: d.default,
		} )
	)
);

const agencyPartnerDirectoryIndexRoute = createRoute( {
	getParentRoute: () => agencyPartnerDirectoryRoute,
	path: '/',
	loader: () => queryClient.ensureQueryData( activeAgencyQuery() ),
} ).lazy( () =>
	import( '../../agency/partner-directory' ).then( ( d ) =>
		createLazyRoute( 'agency-partner-directory' )( {
			component: d.default,
		} )
	)
);

// `/partner-directory/expertise` – apply to or update the directory application
export const agencyPartnerDirectoryExpertiseRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Share your expertise' ),
			},
		],
	} ),
	getParentRoute: () => agencyPartnerDirectoryRoute,
	path: PARTNER_DIRECTORY_EXPERTISE_SEGMENT,
	loader: () => queryClient.ensureQueryData( activeAgencyQuery() ),
} ).lazy( () =>
	import( '../../agency/partner-directory/expertise' ).then( ( d ) =>
		createLazyRoute( 'agency-partner-directory-expertise' )( {
			component: d.default,
		} )
	)
);

// `/hosting` – hosting plans an agency can buy or refer. Each host
// has its own URL, as in the classic dashboard, so the section survives a refresh.
export const marketplaceHostingRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_marketplace' },
	head: () => ( {
		meta: [
			{
				title: __( 'Hosting' ),
			},
		],
	} ),
	getParentRoute: () => agencyRoute,
	path: 'hosting',
	loader: async () => {
		const [ agency ] = await Promise.all( [
			queryClient.ensureQueryData( activeAgencyQuery() ),
			queryClient.ensureQueryData( rawUserPreferencesQuery() ),
		] );
		if ( agency?.id ) {
			// The cart total counts the owned WordPress.com sites; warm that
			// query without holding the page on every license the agency has.
			queryClient.prefetchQuery( agencyLicensesQuery( agency.id ) );
			// The referral toggle's commission badge only shows before the first
			// referral, so the page doesn't wait for the full referrals list.
			queryClient.prefetchQuery( referralsQuery( agency.id ) );
			await Promise.all( [
				queryClient.ensureQueryData( agencyProductsQuery( agency.id ) ),
				queryClient.ensureQueryData( pressableLicensesQuery( agency.id ) ).catch( () => undefined ),
				// Loaded up front so the promos don't push the page down when they arrive.
				// They're optional, so a failure leaves them hidden, not the page.
				queryClient
					.ensureQueryData( agencyAnnouncementsQuery( agency.id ) )
					.catch( () => undefined ),
			] );
		}
	},
} );

// Host names aren't translated.
const HOSTING_SECTION_TITLES: Record< HostingSection, string > = {
	wpcom: 'WordPress.com',
	pressable: 'Pressable',
	vip: 'WordPress VIP',
};

const createMarketplaceHostingSectionRoute = ( section: HostingSection ) =>
	createRoute( {
		head: () => ( {
			meta: [
				{
					title: HOSTING_SECTION_TITLES[ section ],
				},
			],
		} ),
		getParentRoute: () => marketplaceHostingRoute,
		path: section,
	} ).lazy( () =>
		import( '../../agency/marketplace/hosting' ).then( ( d ) =>
			createLazyRoute( `marketplace-hosting-${ section }` )( {
				component: () => <d.default section={ section } />,
			} )
		)
	);

// `/hosting` – the hosts side by side, each leading to its own page.
export const marketplaceHostingIndexRoute = createRoute( {
	getParentRoute: () => marketplaceHostingRoute,
	path: '/',
} ).lazy( () =>
	import( '../../agency/marketplace/hosting' ).then( ( d ) =>
		createLazyRoute( 'marketplace-hosting-index' )( {
			component: () => <d.default />,
		} )
	)
);
export const marketplaceHostingWpcomRoute = createMarketplaceHostingSectionRoute( 'wpcom' );
export const marketplaceHostingPressableRoute = createMarketplaceHostingSectionRoute( 'pressable' );
export const marketplaceHostingVipRoute = createMarketplaceHostingSectionRoute( 'vip' );

// `/hosting/refer-*` – one shared form to refer a client to
// WordPress VIP or to a Pressable Premium plan, as in the classic dashboard.
const createReferHostingRoute = ( type: ReferHostingType, title: () => string ) =>
	createRoute( {
		head: () => ( {
			meta: [
				{
					title: title(),
				},
			],
		} ),
		getParentRoute: () => marketplaceHostingRoute,
		path: MARKETPLACE_HOSTING_REFER_SEGMENTS[ type ],
		loader: () => queryClient.ensureQueryData( wooCountryRegionsQuery() ),
	} ).lazy( () =>
		import( '../../agency/marketplace/refer-hosting' ).then( ( d ) =>
			createLazyRoute( `marketplace-hosting-refer-${ type }` )( {
				component: () => <d.default type={ type } />,
			} )
		)
	);

export const marketplaceHostingReferEnterpriseRoute = createReferHostingRoute( 'enterprise', () =>
	__( 'Refer Enterprise Hosting' )
);
export const marketplaceHostingReferPremiumRoute = createReferHostingRoute( 'premium', () =>
	__( 'Refer Premium Plan' )
);

// `/partner-directory/details` – the agency's public profile details
export const agencyPartnerDirectoryDetailsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Agency details' ),
			},
		],
	} ),
	getParentRoute: () => agencyPartnerDirectoryRoute,
	path: PARTNER_DIRECTORY_DETAILS_SEGMENT,
	beforeLoad: async ( { cause } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		// Mirror the classic app: the profile details are only editable once a
		// directory was approved.
		const agency = await queryClient.ensureQueryData( activeAgencyQuery() );
		if ( ! hasApprovedDirectory( agency?.profile?.partner_directory_application ) ) {
			throw redirectAsNotAllowed( { to: PARTNER_DIRECTORY_ROUTE } );
		}
	},
	loader: () =>
		Promise.all( [
			queryClient.ensureQueryData( activeAgencyQuery() ),
			queryClient.ensureQueryData( wooCountryRegionsQuery() ),
		] ),
} ).lazy( () =>
	import( '../../agency/partner-directory/details' ).then( ( d ) =>
		createLazyRoute( 'agency-partner-directory-details' )( {
			component: d.default,
		} )
	)
);

// `/partner-directory/lead-matching` – the preferences Hire an Expert
// matches clients against. Like the profile details, only open once a
// directory was approved.
export const agencyPartnerDirectoryLeadMatchingRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Lead matching' ),
			},
		],
	} ),
	getParentRoute: () => agencyPartnerDirectoryRoute,
	path: PARTNER_DIRECTORY_LEAD_MATCHING_SEGMENT,
	beforeLoad: async ( { cause } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		const agency = await queryClient.ensureQueryData( activeAgencyQuery() );
		if ( ! hasApprovedDirectory( agency?.profile?.partner_directory_application ) ) {
			throw redirectAsNotAllowed( { to: PARTNER_DIRECTORY_ROUTE } );
		}
	},
	loader: async () => {
		const agency = await queryClient.ensureQueryData( activeAgencyQuery() );
		if ( agency?.id ) {
			await queryClient.ensureQueryData( agencyLeadMatchingQuery( agency.id ) );
		}
	},
} );

const agencyPartnerDirectoryLeadMatchingIndexRoute = createRoute( {
	getParentRoute: () => agencyPartnerDirectoryLeadMatchingRoute,
	path: '/',
} ).lazy( () =>
	import( '../../agency/partner-directory/lead-matching' ).then( ( d ) =>
		createLazyRoute( 'agency-partner-directory-lead-matching' )( {
			component: d.default,
		} )
	)
);

// `/partner-directory/lead-matching/preferences` – every lead matching question on one page
export const agencyPartnerDirectoryLeadMatchingPreferencesRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Lead matching preferences' ),
			},
		],
	} ),
	getParentRoute: () => agencyPartnerDirectoryLeadMatchingRoute,
	path: PARTNER_DIRECTORY_LEAD_MATCHING_PREFERENCES_SEGMENT,
} ).lazy( () =>
	import( '../../agency/partner-directory/lead-matching/preferences' ).then( ( d ) =>
		createLazyRoute( 'agency-partner-directory-lead-matching-preferences' )( {
			component: d.default,
		} )
	)
);

// `/products` – à la carte products an agency can buy or refer
export const marketplaceProductsRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_marketplace' },
	head: () => ( {
		meta: [
			{
				title: __( 'Plugins and add-ons' ),
			},
		],
	} ),
	getParentRoute: () => agencyRoute,
	path: 'products',
	loader: async () => {
		const [ agency ] = await Promise.all( [
			queryClient.ensureQueryData( activeAgencyQuery() ),
			queryClient.ensureQueryData( rawUserPreferencesQuery() ),
		] );
		if ( agency?.id ) {
			// The cart total counts the owned WordPress.com sites; warm that
			// query without holding the page on every license the agency has.
			queryClient.prefetchQuery( agencyLicensesQuery( agency.id ) );
			// The referral toggle's commission badge only shows before the first
			// referral, so the page doesn't wait for the full referrals list.
			queryClient.prefetchQuery( referralsQuery( agency.id ) );
			await Promise.all( [
				queryClient.ensureQueryData( agencyProductsQuery( agency.id ) ),
				// The cart prices Pressable plans by whether the agency owns one.
				queryClient.ensureQueryData( pressableLicensesQuery( agency.id ) ).catch( () => undefined ),
				// Loaded up front so the promos don't push the page down when they arrive.
				// They're optional, so a failure leaves them hidden, not the page.
				queryClient
					.ensureQueryData( agencyAnnouncementsQuery( agency.id ) )
					.catch( () => undefined ),
			] );
		}
	},
} ).lazy( () =>
	import( '../../agency/marketplace/products' ).then( ( d ) =>
		createLazyRoute( 'marketplace-products' )( {
			component: d.default,
		} )
	)
);

// A full-screen page's `from` search param: the page its Back link returns to.
function parseFromSearch( search: Record< string, unknown > ) {
	return typeof search.from === 'string' && search.from.startsWith( '/' ) ? search.from : undefined;
}

// `/referral-checkout` – request a client's payment for the referral
// cart, or for the plan of one development site when `referral_blog_id`
// names it. Takes the whole screen, like the WordPress.com checkout the paid
// cart goes to; `from` is the page the Back link returns to. An agency that is
// not approved yet is sent back to the marketplace.
export const marketplaceReferralCheckoutRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_marketplace', isFullscreen: true },
	head: () => ( {
		meta: [
			{
				title: __( 'Referral checkout' ),
			},
		],
	} ),
	getParentRoute: () => agencyRoute,
	path: 'referral-checkout',
	validateSearch: (
		search: Record< string, unknown >
	): { from?: string; referral_blog_id?: number } => {
		const referralBlogId = Number( search.referral_blog_id );
		return {
			from: parseFromSearch( search ),
			referral_blog_id:
				Number.isInteger( referralBlogId ) && referralBlogId > 0 ? referralBlogId : undefined,
		};
	},
	loaderDeps: ( { search: { referral_blog_id } } ) => ( { referral_blog_id } ),
	loader: async ( { deps: { referral_blog_id } } ) => {
		const agency = await queryClient.ensureQueryData( activeAgencyQuery() );
		if ( ! isAgencyApproved( agency ) ) {
			throw dashboardRedirect( { to: '/marketplace' } );
		}
		if ( agency?.id ) {
			queryClient.prefetchQuery( agencyLicensesQuery( agency.id ) );
			await Promise.all( [
				queryClient.ensureQueryData( agencyProductsQuery( agency.id ) ),
				queryClient.ensureQueryData( pressableLicensesQuery( agency.id ) ).catch( () => undefined ),
				referral_blog_id &&
					queryClient
						.ensureQueryData( agencyDevSiteLicenseQuery( agency.id, referral_blog_id ) )
						.catch( () => undefined ),
			] );
		}
	},
} ).lazy( () =>
	import( '../../agency/marketplace/referral-checkout' ).then( ( d ) =>
		createLazyRoute( 'marketplace-referral-checkout' )( {
			component: d.default,
		} )
	)
);

// `/purchases` – licenses, invoices, and payment methods
export const marketplacePurchasesRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_jetpack_licensing' },
	head: () => ( {
		meta: [
			{
				title: __( 'Purchases' ),
			},
		],
	} ),
	getParentRoute: () => agencyRoute,
	path: 'purchases',
	// The list's page, search and status filter.
	validateSearch: (
		search: Record< string, unknown >
	): {
		page?: number;
		search?: string;
		status?: string;
	} => {
		const page = Number( search.page );
		const asString = ( value: unknown ) => ( typeof value === 'string' ? value : undefined );
		return {
			page: Number.isInteger( page ) && page > 0 ? page : undefined,
			search: asString( search.search ),
			status: asString( search.status ),
		};
	},
	loader: async () => {
		await Promise.all( [
			queryClient.ensureQueryData( activeAgencyQuery() ),
			queryClient.ensureQueryData( rawUserPreferencesQuery() ),
		] );
	},
} );

export const marketplacePurchasesIndexRoute = createRoute( {
	getParentRoute: () => marketplacePurchasesRoute,
	path: '/',
} ).lazy( () =>
	import( '../../agency/marketplace/purchases' ).then( ( d ) =>
		createLazyRoute( 'marketplace-purchases' )( {
			component: d.default,
		} )
	)
);

// `/purchases/crm-downloads/$licenseKey` – Jetpack CRM extension downloads
export const marketplacePurchasesCrmDownloadsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'CRM downloads' ),
			},
		],
	} ),
	getParentRoute: () => marketplacePurchasesRoute,
	path: `${ CRM_DOWNLOADS_SEGMENT }/$licenseKey`,
} ).lazy( () =>
	import( '../../agency/marketplace/purchases/crm-downloads' ).then( ( d ) =>
		createLazyRoute( 'marketplace-purchases-crm-downloads' )( {
			component: d.default,
		} )
	)
);

// `/exclusive-offers` – partner offers (Refer / Resell)
export const exclusiveOffersRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_exclusive_offers' },
	head: () => ( {
		meta: [
			{
				title: __( 'Exclusive offers' ),
			},
		],
	} ),
	getParentRoute: () => agencyRoute,
	path: 'exclusive-offers',
} ).lazy( () =>
	import( '../../agency/marketplace/exclusive-offers' ).then( ( d ) =>
		createLazyRoute( 'exclusive-offers' )( {
			component: d.default,
		} )
	)
);

export type MarketplaceSection = {
	route: AnyRoute;
	supports: keyof AgencySupports;
	label: () => string;
};

// The Marketplace sections in sidebar order: the sidebar renders one sub-item
// per accessible section, and the `/marketplace` redirect sends the user to
// the first section their app variant supports and their capabilities allow.
// Purchases is part of the Marketplace feature, so it shares the flag.
export const marketplaceSections: MarketplaceSection[] = [
	{ route: marketplaceHostingRoute, supports: 'marketplace', label: () => __( 'Hosting' ) },
	{
		route: marketplaceProductsRoute,
		supports: 'marketplace',
		label: () => __( 'Plugins and add-ons' ),
	},
	{ route: marketplacePurchasesRoute, supports: 'marketplace', label: () => __( 'Purchases' ) },
	{
		route: exclusiveOffersRoute,
		supports: 'exclusiveOffers',
		label: () => __( 'Exclusive offers' ),
	},
];

export function isMarketplaceSectionAvailable(
	section: MarketplaceSection,
	agencySupports: AgencySupports,
	capabilities: readonly string[]
): boolean {
	return (
		agencySupports[ section.supports ] &&
		isRouteAllowedByCapabilities( section.route, capabilities )
	);
}

// `/marketplace` – no screen of its own; sends the user to the first Marketplace
// section their capabilities allow, so stale `/marketplace` links keep working.
export const marketplaceRoute = createRoute( {
	// Any-of: reaching the redirect only requires access to one of the sections.
	staticData: {
		requiresAgencyCapability: [
			'a4a_read_marketplace',
			'a4a_read_exclusive_offers',
			'a4a_jetpack_licensing',
		],
	},
	getParentRoute: () => agencyRoute,
	path: 'marketplace',
	beforeLoad: async ( { cause, context } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		const agencySupports = context.config.supports.agency;
		const activeAgency = await queryClient.ensureQueryData( activeAgencyQuery() );
		const capabilities = activeAgency?.user?.capabilities ?? [];
		const availableSections = agencySupports
			? marketplaceSections.filter( ( section ) =>
					isMarketplaceSectionAvailable( section, agencySupports, capabilities )
				)
			: [];
		// Pressable owners mostly come to buy products, so they land on Products as in classic.
		const ownsPressable = getPressableOwnershipType( activeAgency ) !== 'none';
		const destination =
			( ownsPressable &&
				availableSections.find( ( section ) => section.route === marketplaceProductsRoute ) ) ||
			availableSections[ 0 ];

		if ( ! destination ) {
			throw redirectAsNotAllowed( { to: '/overview' } );
		}

		throw dashboardRedirect( { to: destination.route.fullPath } );
	},
} );

// `/library` – guides, articles, and training for agencies
export const learnRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_learn' },
	head: () => ( {
		meta: [
			{
				title: __( 'Library' ),
			},
		],
	} ),
	getParentRoute: () => agencyRoute,
	path: 'library',
	// The view's search, plus the resource whose details are open. The library
	// reveals more results in place rather than paging, so there's no page.
	validateSearch: ( search: Record< string, unknown > ): { search?: string; resource?: number } => {
		const resource = Number( search.resource );
		return {
			search: typeof search.search === 'string' ? search.search : undefined,
			resource: Number.isInteger( resource ) && resource > 0 ? resource : undefined,
		};
	},
	loader: () => queryClient.ensureQueryData( agencyEnablementResourcesQuery() ),
} ).lazy( () =>
	import( '../../agency/resources/learn' ).then( ( d ) =>
		createLazyRoute( 'resources-learn' )( {
			component: d.default,
		} )
	)
);

// `/dev-tools` – developer tools that help agencies build, test, and demo
export const devToolsRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_learn' },
	head: () => ( {
		meta: [
			{
				title: __( 'Developer tools' ),
			},
		],
	} ),
	getParentRoute: () => agencyRoute,
	path: 'dev-tools',
} ).lazy( () =>
	import( '../../agency/resources/dev-tools' ).then( ( d ) =>
		createLazyRoute( 'resources-dev-tools' )( {
			component: d.default,
		} )
	)
);

// Prefetch MCP settings for the screens that read them. The connect screen is
// static, so it intentionally doesn't depend on this request.
const ensureMcpSettings = async () => {
	const agency = await queryClient.ensureQueryData( activeAgencyQuery() );
	if ( agency?.id ) {
		await queryClient.ensureQueryData( mcpSettingsQuery( agency.id ) );
	}
};

export const mcpRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_learn' },
	head: () => ( { meta: [ { title: __( 'AI and MCP' ) } ] } ),
	getParentRoute: () => agencyRoute,
	path: 'agency/ai',
} );

const mcpOverviewRoute = createRoute( {
	getParentRoute: () => mcpRoute,
	path: '/',
	loader: ensureMcpSettings,
} ).lazy( () =>
	import( '../../agency/resources/mcp' ).then( ( d ) =>
		createLazyRoute( 'resources-mcp' )( { component: d.default } )
	)
);

const mcpReadToolsRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Read' ) } ] } ),
	getParentRoute: () => mcpRoute,
	path: 'read',
	loader: ensureMcpSettings,
} ).lazy( () =>
	import( '../../agency/resources/mcp/read-tools' ).then( ( d ) =>
		createLazyRoute( 'resources-mcp-read' )( { component: d.default } )
	)
);

const mcpWriteToolsRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Write' ) } ] } ),
	getParentRoute: () => mcpRoute,
	path: 'write',
	loader: ensureMcpSettings,
} ).lazy( () =>
	import( '../../agency/resources/mcp/write-tools' ).then( ( d ) =>
		createLazyRoute( 'resources-mcp-write' )( { component: d.default } )
	)
);

const mcpStarterPromptsRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Starter prompts' ) } ] } ),
	getParentRoute: () => mcpRoute,
	path: 'prompts',
} ).lazy( () =>
	import( '../../agency/resources/mcp/starter-prompts' ).then( ( d ) =>
		createLazyRoute( 'resources-mcp-prompts' )( { component: d.default } )
	)
);

const mcpConnectRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Connect external AI assistant' ) } ] } ),
	getParentRoute: () => mcpRoute,
	path: 'connect',
} ).lazy( () =>
	import( '../../agency/resources/mcp/connect-agent' ).then( ( d ) =>
		createLazyRoute( 'resources-mcp-connect' )( { component: d.default } )
	)
);

// `/sites` – agency-managed sites
export const agencySitesRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_managed_sites' },
	head: () => ( {
		meta: [ { title: __( 'Sites' ) } ],
	} ),
	getParentRoute: () => agencyRoute,
	path: 'sites',
	loader: async () => {
		const agency = await queryClient.ensureQueryData( activeAgencyQuery() );
		await Promise.all( [
			queryClient.ensureQueryData( rawUserPreferencesQuery() ),
			// The header counts the licenses waiting to be set up, so settle it
			// before the first paint rather than letting the line pop in.
			agency
				? queryClient
						.ensureQueryData( agencyPendingSitesQuery( agency.id ) )
						.catch( () => undefined )
				: undefined,
		] );
	},
} ).lazy( () =>
	import( '../../agency/sites' ).then( ( d ) =>
		createLazyRoute( 'agency-sites' )( {
			component: d.default,
		} )
	)
);

// `/agency/team` – manage agency team members and invitations
export const agencyTeamRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_users' },
	head: () => ( {
		meta: [ { title: __( 'Team' ) } ],
	} ),
	getParentRoute: () => agencyRoute,
	path: 'agency/team',
	loader: () => queryClient.ensureQueryData( rawUserPreferencesQuery() ),
} ).lazy( () =>
	import( '../../agency/team' ).then( ( d ) =>
		createLazyRoute( 'agency-team' )( {
			component: d.default,
		} )
	)
);

// `/agency/dashboard` – which dashboard the agency uses; only the owner can change it. Agencies
// that can't switch see only the feedback form here.
export const agencyDashboardOptInRoute = createRoute( {
	head: ( { loaderData }: { loaderData?: { canSwitch: boolean } } ) => ( {
		meta: [
			{ title: loaderData?.canSwitch === false ? __( 'Feedback' ) : __( 'Classic dashboard' ) },
		],
	} ),
	getParentRoute: () => agencyRoute,
	path: 'agency/dashboard',
	beforeLoad: async ( { cause } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		const agency = await queryClient.ensureQueryData( activeAgencyQuery() );
		if ( ! canOpenAgencyDashboardPage( agency ) ) {
			throw redirectAsNotAllowed( { to: '/overview' } );
		}
	},
	loader: async () => ( {
		canSwitch: canSwitchAgencyDashboard( await queryClient.ensureQueryData( activeAgencyQuery() ) ),
	} ),
} ).lazy( () =>
	import( '../../agency/dashboard-opt-in' ).then( ( d ) =>
		createLazyRoute( 'agency-dashboard-opt-in' )( {
			component: d.default,
		} )
	)
);

// `/team/invite/accept` – accept an invitation to join an agency team. Sits
// outside the agency routes: the invited user has no agency until it succeeds.
export const agencyTeamAcceptInviteRoute = createRoute( {
	staticData: { isFullscreen: true },
	head: () => ( {
		meta: [ { title: __( 'Accept team invite' ) } ],
	} ),
	getParentRoute: () => rootRoute,
	path: TEAM_ACCEPT_INVITE_ROUTE,
	validateSearch: ( search ): { agency_id?: number; invite_id?: number; secret?: string } => {
		const agencyId = Number( search.agency_id );
		const inviteId = Number( search.invite_id );
		return {
			agency_id: Number.isInteger( agencyId ) && agencyId > 0 ? agencyId : undefined,
			invite_id: Number.isInteger( inviteId ) && inviteId > 0 ? inviteId : undefined,
			secret: typeof search.secret === 'string' ? search.secret : undefined,
		};
	},
} ).lazy( () =>
	import( '../../agency/team/accept-invite' ).then( ( d ) =>
		createLazyRoute( 'agency-team-accept-invite' )( {
			component: () => {
				const {
					agency_id: agencyId,
					invite_id: inviteId,
					secret,
				} = agencyTeamAcceptInviteRoute.useSearch();
				return <d.default agencyId={ agencyId } inviteId={ inviteId } secret={ secret } />;
			},
		} )
	)
);

// `/referrals` – referral commissions
export const earnReferralsRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_referrals' },
	head: () => ( { meta: [ { title: __( 'Referrals' ) } ] } ),
	getParentRoute: () => agencyRoute,
	path: 'referrals',
	// The referral checkout returns here with the request it just sent, for the banner.
	validateSearch: (
		search: Record< string, unknown >
	): {
		new_referral_order_email?: string;
		new_referral_order_checkout_url?: string;
		flow_type?: 'send' | 'copy';
		link_copied?: boolean;
	} => ( {
		new_referral_order_email:
			typeof search.new_referral_order_email === 'string'
				? search.new_referral_order_email
				: undefined,
		new_referral_order_checkout_url:
			typeof search.new_referral_order_checkout_url === 'string' &&
			isReferralCheckoutUrl( search.new_referral_order_checkout_url )
				? search.new_referral_order_checkout_url
				: undefined,
		flow_type:
			search.flow_type === 'copy' || search.flow_type === 'send' ? search.flow_type : undefined,
		link_copied: typeof search.link_copied === 'boolean' ? search.link_copied : undefined,
	} ),
} ).lazy( () =>
	import( '../../agency/earn/referrals' ).then( ( d ) =>
		createLazyRoute( 'earn-referrals' )( { component: d.default } )
	)
);

// `/woopayments` – WooPayments revenue share
export const earnWooPaymentsRoute = createRoute( {
	// TODO: replace with a dedicated WooPayments capability when one exists.
	staticData: { requiresAgencyCapability: 'a4a_read_referrals' },
	head: () => ( { meta: [ { title: __( 'WooPayments' ) } ] } ),
	getParentRoute: () => agencyRoute,
	path: 'woopayments',
	loader: async () => {
		const agency = await queryClient.ensureQueryData( activeAgencyQuery() );
		if ( ! agency?.id ) {
			return;
		}
		const [ sitesWithPlugins, licenses ] = await Promise.all( [
			queryClient.ensureQueryData(
				agencySitesWithPluginsQuery( agency.id, [ WOOPAYMENTS_PLUGIN ] )
			),
			queryClient.ensureQueryData( wooPaymentsLicensesQuery( agency.id ) ),
		] );
		if ( sitesWithPlugins.length > 0 || licenses.length > 0 ) {
			await Promise.all( [
				queryClient.ensureQueryData( agencyWooPaymentsDataQuery( agency.id ) ),
				queryClient.ensureQueryData( tipaltiPayeeQuery( agency.id ) ),
			] );
		}
	},
} ).lazy( () =>
	import( '../../agency/earn/woopayments' ).then( ( d ) =>
		createLazyRoute( 'earn-woopayments' )( { component: d.default } )
	)
);

async function isAgencyWooPaymentsSite( siteId: number ): Promise< boolean > {
	const agency = await queryClient.ensureQueryData( activeAgencyQuery() );
	if ( ! agency?.id ) {
		return false;
	}

	const [ licenses, sitesWithPlugins ] = await Promise.all( [
		queryClient.ensureQueryData( wooPaymentsLicensesQuery( agency.id ) ),
		queryClient.ensureQueryData( agencySitesWithPluginsQuery( agency.id, [ WOOPAYMENTS_PLUGIN ] ) ),
	] );
	if (
		licenses.some( ( license ) => license.blog_id === siteId ) ||
		sitesWithPlugins.some( ( site ) => site.blog_id === siteId )
	) {
		return true;
	}

	const site = await queryClient.ensureQueryData( siteByIdQuery( siteId ) );
	const agencySite = await queryClient.ensureQueryData( agencySiteQuery( site.slug ) );
	return !! agencySite;
}

// `/woopayments/setup/$siteId` – install + activate WooPayments on a managed site
export const earnWooPaymentsSetupRoute = createRoute( {
	// TODO: replace with a dedicated WooPayments capability when one exists.
	staticData: { requiresAgencyCapability: 'a4a_read_referrals' },
	head: () => ( { meta: [ { title: __( 'Set up WooPayments' ) } ] } ),
	getParentRoute: () => agencyRoute,
	path: 'woopayments/setup/$siteId',
	beforeLoad: ( { params: { siteId } } ) => {
		if ( parseSiteIdParam( siteId ) === null ) {
			throw dashboardRedirect( { to: '/woopayments' } );
		}
	},
	loader: async ( { params: { siteId } } ) => {
		if ( ! ( await isAgencyWooPaymentsSite( Number( siteId ) ) ) ) {
			throw dashboardRedirect( { to: '/woopayments' } );
		}
	},
} ).lazy( () =>
	import( '../../agency/earn/woopayments/setup' ).then( ( d ) =>
		createLazyRoute( 'earn-woopayments-setup' )( { component: d.default } )
	)
);

// `/migrations` – migration commissions
export const earnMigrationsRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_migrations' },
	head: () => ( { meta: [ { title: __( 'Migrations' ) } ] } ),
	getParentRoute: () => agencyRoute,
	path: 'migrations',
} ).lazy( () =>
	import( '../../agency/earn/migrations' ).then( ( d ) =>
		createLazyRoute( 'earn-migrations' )( { component: d.default } )
	)
);

// `/payout-settings` – where and how the agency gets paid. Takes the whole screen around
// the embedded Tipalti form; `from` is the page the Back link returns to.
export const earnPayoutSettingsRoute = createRoute( {
	staticData: {
		// TODO: replace with a top-level `a4a_read_earnings` capability when one exists.
		requiresAgencyCapability: [ 'a4a_read_referrals', 'a4a_read_migrations' ],
		isFullscreen: true,
	},
	head: () => ( { meta: [ { title: __( 'Payout settings' ) } ] } ),
	getParentRoute: () => agencyRoute,
	path: 'payout-settings',
	validateSearch: ( search: Record< string, unknown > ): { from?: string } => ( {
		from: parseFromSearch( search ),
	} ),
	beforeLoad: async ( { cause } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		const agency = await queryClient.ensureQueryData( activeAgencyQuery() );
		if ( ! isAgencyApproved( agency ) ) {
			throw dashboardRedirect( { to: '/overview' } );
		}
	},
} ).lazy( () =>
	import( '../../agency/earn/payout-settings' ).then( ( d ) =>
		createLazyRoute( 'earn-payout-settings' )( { component: d.default } )
	)
);

// The Earn sections in sidebar order.
export const earnSectionRoutes = [
	earnReferralsRoute,
	earnWooPaymentsRoute,
	earnPayoutSettingsRoute,
];

// `/referrals/$referralId` – referral (client) detail view; hosts the tab routes
export const earnReferralRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_referrals' },
	head: ( { loaderData }: { loaderData?: { referral?: Referral } } ) => ( {
		meta: [ { title: loaderData?.referral?.client.email || __( 'Referral details' ) } ],
	} ),
	getParentRoute: () => agencyRoute,
	path: 'referrals/$referralId',
	loader: async ( { params: { referralId } } ) => {
		const agency = await queryClient.ensureQueryData( activeAgencyQuery() );
		const agencyId = agency?.id ?? 0;
		if ( ! agencyId ) {
			return {};
		}
		const [ referrals ] = await Promise.all( [
			queryClient.ensureQueryData( referralsQuery( agencyId ) ),
			queryClient.ensureQueryData( agencyProductsQuery( agencyId ) ).catch( () => undefined ),
		] );
		queryClient.prefetchQuery( referralCommissionPayoutQuery( agencyId ) );
		return { referral: referrals.find( ( item ) => String( item.id ) === referralId ) };
	},
	component: Outlet,
} );

const earnReferralOverviewRoute = createRoute( {
	getParentRoute: () => earnReferralRoute,
	path: '/',
} ).lazy( () =>
	import( '../../agency/earn/referrals/referral/overview' ).then( ( d ) =>
		createLazyRoute( 'earn-referral-overview' )( { component: d.default } )
	)
);

const earnReferralOrdersRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Referrals' ) } ] } ),
	getParentRoute: () => earnReferralRoute,
	path: 'orders',
} ).lazy( () =>
	import( '../../agency/earn/referrals/referral/referrals-tab' ).then( ( d ) =>
		createLazyRoute( 'earn-referral-orders' )( { component: d.default } )
	)
);

const earnReferralPurchasesRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Purchases' ) } ] } ),
	getParentRoute: () => earnReferralRoute,
	path: 'purchases',
} ).lazy( () =>
	import( '../../agency/earn/referrals/referral/purchases' ).then( ( d ) =>
		createLazyRoute( 'earn-referral-purchases' )( { component: d.default } )
	)
);

// `/sites/$siteSlug` – agency site detail (a layout that hosts the section routes)
export const agencySiteRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_managed_sites' },
	head: ( { params: { siteSlug } }: { params: { siteSlug: string } } ) => {
		const site = queryClient.getQueryData< Site >( siteBySlugQuery( siteSlug ).queryKey );
		return { meta: [ { title: site && getSiteDisplayName( site ) } ] };
	},
	getParentRoute: () => agencyRoute,
	path: 'sites/$siteSlug',
	beforeLoad: async ( { cause, params: { siteSlug }, matches } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		let site;
		try {
			site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		} catch {
			// Do nothing and propagate the error through the loader function.
			return;
		}

		// Keep the router in sync with the sidebar, which only offers the overview
		// to team members without access to the site. The overview explains how
		// to get access.
		const agency = await queryClient.ensureQueryData( activeAgencyQuery() );
		if (
			isTeamMemberWithoutSiteAccess( site, agency ) &&
			! isOnAgencySiteOverviewRoute( matches.at( -1 )?.routeId )
		) {
			throw dashboardRedirect( { to: `/sites/${ siteSlug }` } );
		}

		const siteTypeSupports = getSiteTypeFeatureSupports( site );
		for ( const match of matches ) {
			const required = match.staticData?.requiresSiteTypeSupport;
			if ( required && ! siteTypeSupports[ required ] ) {
				throw redirectAsNotAllowed( { to: `/sites/${ siteSlug }` } );
			}
		}
	},
	loader: async ( { params: { siteSlug } } ) => {
		// The sidebar needs the full site to decide section visibility before first paint.
		const [ site ] = await Promise.all( [
			queryClient.ensureQueryData( agencySiteQuery( siteSlug ) ),
			queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) ),
		] );
		if ( ! site ) {
			throw notFound();
		}
		return site;
	},
} ).lazy( () =>
	import( '../../agency/sites/site' ).then( ( d ) =>
		createLazyRoute( 'agency-site' )( {
			component: d.default,
		} )
	)
);

const agencySiteOverviewRoute = createRoute( {
	getParentRoute: () => agencySiteRoute,
	path: '/',
	loader: async ( { params: { siteSlug } } ) => {
		const [ site, agencySite, agency ] = await Promise.all( [
			queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) ),
			queryClient.ensureQueryData( agencySiteQuery( siteSlug ) ),
			queryClient.ensureQueryData( activeAgencyQuery() ),
		] );
		if ( isTeamMemberWithoutSiteAccess( site, agency ) ) {
			return;
		}

		queryClient.prefetchQuery( sitePerformancePagesQuery( site.ID ) );

		// Settle the plan card before first paint, so a Pressable site does not
		// show the Jetpack card first and then swap to the Pressable one.
		if ( isPressableSite( agencySite ) && agency?.id ) {
			await Promise.all( [
				queryClient.ensureQueryData( agencyProductsQuery( agency.id ) ).catch( () => undefined ),
				queryClient.ensureQueryData( pressableLicensesQuery( agency.id ) ).catch( () => undefined ),
			] );
		}
	},
} ).lazy( () =>
	import( '../../agency/sites/site/overview' ).then( ( d ) =>
		createLazyRoute( 'agency-site-overview' )( {
			component: d.default,
		} )
	)
);

// `/sites/$siteSlug/backups` – layout that hosts the backups list/detail views
export const agencySiteBackupsRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Backups' ) } ] } ),
	getParentRoute: () => agencySiteRoute,
	path: 'backups',
	validateSearch: validateDateRangeSearch,
	loader: async ( { params: { siteSlug } } ) => {
		const [ agencySite, site ] = await Promise.all( [
			queryClient.ensureQueryData( agencySiteQuery( siteSlug ) ),
			queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) ),
		] );

		if ( ! agencySite?.has_backup ) {
			return;
		}

		await Promise.all( [
			queryClient.ensureQueryData( siteSettingsQuery( site.ID ) ),
			queryClient.ensureQueryData( siteBackupsQuery( site.ID ) ),
		] );
	},
} ).lazy( () =>
	import( '../../agency/sites/site/backups' ).then( ( d ) =>
		createLazyRoute( 'agency-site-backups' )( {
			component: d.default,
		} )
	)
);

export const agencySiteBackupsIndexRoute = createRoute( {
	getParentRoute: () => agencySiteBackupsRoute,
	path: '/',
} ).lazy( () =>
	import( '../../agency/sites/site/backups-list-page' ).then( ( d ) =>
		createLazyRoute( 'agency-site-backups-index' )( {
			component: d.default,
		} )
	)
);

// `/sites/$siteSlug/backups/$rewindId` – layout hosting the detail view + restore/download flows
export const agencySiteBackupDetailRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Backups' ) } ] } ),
	getParentRoute: () => agencySiteBackupsRoute,
	path: '$rewindId',
} );

const agencySiteBackupDetailIndexRoute = createRoute( {
	getParentRoute: () => agencySiteBackupDetailRoute,
	path: '/',
} ).lazy( () =>
	import( '../../agency/sites/site/backups-list-page' ).then( ( d ) =>
		createLazyRoute( 'agency-site-backup-detail' )( {
			component: d.default,
		} )
	)
);

export const agencySiteBackupRestoreRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Site restore' ) } ] } ),
	getParentRoute: () => agencySiteBackupDetailRoute,
	path: 'restore',
} ).lazy( () =>
	import( '../../agency/sites/site/backup-restore' ).then( ( d ) =>
		createLazyRoute( 'agency-site-backup-restore' )( {
			component: d.default,
		} )
	)
);

export const agencySiteBackupDownloadRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Download backup' ) } ] } ),
	getParentRoute: () => agencySiteBackupDetailRoute,
	path: 'download',
	validateSearch: ( search ) => {
		const downloadId = Number( search.downloadId );
		return {
			downloadId: downloadId > 0 ? downloadId : undefined,
		};
	},
} ).lazy( () =>
	import( '../../agency/sites/site/backup-download' ).then( ( d ) =>
		createLazyRoute( 'agency-site-backup-download' )( {
			component: d.default,
		} )
	)
);

// `/sites/$siteSlug/scan` – layout that gates on the agency site's has_scan flag
const agencySiteScanRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Scan' ) } ] } ),
	getParentRoute: () => agencySiteRoute,
	path: 'scan',
	loader: async ( { params: { siteSlug } } ) => {
		const agencySite = await queryClient.ensureQueryData( agencySiteQuery( siteSlug ) );
		if ( ! agencySite?.has_scan ) {
			return;
		}
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		await Promise.all( [
			queryClient.ensureQueryData( siteSettingsQuery( site.ID ) ),
			queryClient.ensureQueryData( siteScanQuery( site.ID ) ),
		] );
	},
} ).lazy( () =>
	import( '../../agency/sites/site/scan' ).then( ( d ) =>
		createLazyRoute( 'agency-site-scan' )( {
			component: d.default,
		} )
	)
);

// `/sites/$siteSlug/logs` – logs parent, redirects to the activity log
export const agencySiteLogsRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Logs' ) } ] } ),
	getParentRoute: () => agencySiteRoute,
	path: 'logs',
} );

const agencySiteLogsIndexRoute = createRoute( {
	getParentRoute: () => agencySiteLogsRoute,
	path: '/',
	beforeLoad: ( { params: { siteSlug } } ) => {
		throw dashboardRedirect( { to: `/sites/${ siteSlug }/logs/activity` } );
	},
} );

// `/sites/$siteSlug/logs/activity` – activity log detailed view
export const agencySiteActivityRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Activity' ) } ] } ),
	getParentRoute: () => agencySiteLogsRoute,
	path: 'activity',
	validateSearch: validateDateRangeSearch,
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( ! site.__inaccessible_jetpack_error ) {
			await queryClient.prefetchQuery( siteSettingsQuery( site.ID ) );
		}
	},
} ).lazy( () =>
	import( '../../agency/sites/site/activity' ).then( ( d ) =>
		createLazyRoute( 'agency-site-activity' )( {
			component: d.default,
		} )
	)
);

const agencySiteScanIndexRoute = createRoute( {
	getParentRoute: () => agencySiteScanRoute,
	path: '/',
	beforeLoad: ( { params: { siteSlug } } ) => {
		throw dashboardRedirect( { to: `/sites/${ siteSlug }/scan/active` } );
	},
} );

export const agencySiteScanActiveRoute = createRoute( {
	getParentRoute: () => agencySiteScanRoute,
	path: 'active',
} ).lazy( () =>
	import( '../../agency/sites/site/scan-page' ).then( ( d ) =>
		createLazyRoute( 'agency-site-scan-active' )( {
			component: () => <d.default scanTab="active" />,
		} )
	)
);

export const agencySiteScanHistoryRoute = createRoute( {
	getParentRoute: () => agencySiteScanRoute,
	path: 'history',
} ).lazy( () =>
	import( '../../agency/sites/site/scan-page' ).then( ( d ) =>
		createLazyRoute( 'agency-site-scan-history' )( {
			component: () => <d.default scanTab="history" />,
		} )
	)
);

// `/sites/$siteSlug/performance` - layout hosting the page speed and server response views
const agencySitePerformanceRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'performance' },
	head: () => ( { meta: [ { title: __( 'Performance' ) } ] } ),
	getParentRoute: () => agencySiteRoute,
	path: 'performance',
	loader: () => prefetchApmAccess(),
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/performance/layout' ).then( ( d ) =>
		createLazyRoute( 'agency-site-performance' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);

const agencySitePerformanceIndexRoute = createRoute( {
	getParentRoute: () => agencySitePerformanceRoute,
	path: '/',
	beforeLoad: ( { params: { siteSlug } } ) => {
		throw dashboardRedirect( { to: `/sites/${ siteSlug }/performance/frontend` } );
	},
} );

export const agencySitePerformanceFrontendRoute = createRoute( {
	getParentRoute: () => agencySitePerformanceRoute,
	path: 'frontend',
	validateSearch: validatePerformanceFrontendSearch,
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/performance/frontend' ).then( ( d ) =>
		createLazyRoute( 'agency-site-performance-frontend' )( {
			component: () => (
				<d.default
					siteSlug={ agencySiteRoute.useParams().siteSlug }
					search={ agencySitePerformanceFrontendRoute.useSearch() }
				/>
			),
		} )
	)
);

export const agencySitePerformanceBackendRoute = createRoute( {
	getParentRoute: () => agencySitePerformanceRoute,
	path: 'backend',
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}
		if ( ! ( await canViewApm() ) ) {
			throw redirectAsNotAllowed( {
				to: agencySitePerformanceFrontendRoute.fullPath,
				params: { siteSlug },
			} );
		}
	},
} );

async function prefetchAgencyApmAggregate( siteSlug: string ) {
	const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
	// The page shows an upsell instead of APM data on these plans.
	if ( ! hasBackendAccess( site.plan?.product_slug ) ) {
		return;
	}
	const { getStoredOrDefaultTimeframe, TIMEFRAME_SECONDS } =
		await import( '../../sites/apm/utils/timeframe' );
	const windowSec = TIMEFRAME_SECONDS[ getStoredOrDefaultTimeframe() ];
	await queryClient.ensureQueryData( siteApmAggregateRollingQuery( site.ID, windowSec ) );
}

export const agencySitePerformanceBackendIndexRoute = createRoute( {
	getParentRoute: () => agencySitePerformanceBackendRoute,
	path: '/',
	loader: ( { params: { siteSlug } } ) => prefetchAgencyApmAggregate( siteSlug ),
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/performance/backend' ).then( ( d ) =>
		createLazyRoute( 'agency-site-performance-backend' )( {
			component: () => (
				<d.default siteSlug={ agencySiteRoute.useParams().siteSlug } tab="overview" />
			),
		} )
	)
);

export const agencySitePerformanceBackendTransactionsRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Transactions' ) } ] } ),
	getParentRoute: () => agencySitePerformanceBackendRoute,
	path: 'transactions',
	loader: ( { params: { siteSlug } } ) => prefetchAgencyApmAggregate( siteSlug ),
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/performance/backend' ).then( ( d ) =>
		createLazyRoute( 'agency-site-performance-backend-transactions' )( {
			component: () => (
				<d.default siteSlug={ agencySiteRoute.useParams().siteSlug } tab="transactions" />
			),
		} )
	)
);

export const agencySitePerformanceBackendWordPressRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'WordPress' ) } ] } ),
	getParentRoute: () => agencySitePerformanceBackendRoute,
	path: 'wordpress',
	loader: ( { params: { siteSlug } } ) => prefetchAgencyApmAggregate( siteSlug ),
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/performance/backend' ).then( ( d ) =>
		createLazyRoute( 'agency-site-performance-backend-wordpress' )( {
			component: () => (
				<d.default siteSlug={ agencySiteRoute.useParams().siteSlug } tab="wordpress" />
			),
		} )
	)
);

export const agencySitePerformanceBackendDatabaseRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Database' ) } ] } ),
	getParentRoute: () => agencySitePerformanceBackendRoute,
	path: 'database',
	loader: ( { params: { siteSlug } } ) => prefetchAgencyApmAggregate( siteSlug ),
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/performance/backend' ).then( ( d ) =>
		createLazyRoute( 'agency-site-performance-backend-database' )( {
			component: () => (
				<d.default siteSlug={ agencySiteRoute.useParams().siteSlug } tab="database" />
			),
		} )
	)
);

export const agencySitePerformanceBackendExternalRequestsRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'External requests' ) } ] } ),
	getParentRoute: () => agencySitePerformanceBackendRoute,
	path: 'external-requests',
	loader: ( { params: { siteSlug } } ) => prefetchAgencyApmAggregate( siteSlug ),
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/performance/backend' ).then( ( d ) =>
		createLazyRoute( 'agency-site-performance-backend-external-requests' )( {
			component: () => (
				<d.default siteSlug={ agencySiteRoute.useParams().siteSlug } tab="external-requests" />
			),
		} )
	)
);

export const agencySitePerformanceBackendRequestDetailRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Request' ) } ] } ),
	getParentRoute: () => agencySitePerformanceBackendRoute,
	path: 'requests',
	validateSearch: ( search ): { method: string; route: string; bucket?: string } => ( {
		method: typeof search.method === 'string' ? search.method : '',
		route: typeof search.route === 'string' ? search.route : '',
		bucket: typeof search.bucket === 'string' ? search.bucket : undefined,
	} ),
	loaderDeps: ( { search: { method, route } } ) => ( { method, route } ),
	loader: async ( { params: { siteSlug }, deps: { method, route } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		const { TIMEFRAME_SECONDS, getStoredOrDefaultTimeframe } =
			await import( '../../sites/apm/utils/timeframe' );
		const windowSec = TIMEFRAME_SECONDS[ getStoredOrDefaultTimeframe() ];
		await queryClient.ensureQueryData(
			siteApmDetailQuery( site.ID, { method, route, windowSec } )
		);
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/performance/backend/requests' ).then( ( d ) =>
		createLazyRoute( 'agency-site-performance-backend-request-detail' )( {
			component: () => {
				const { siteSlug } = agencySiteRoute.useParams();
				const { method, route, bucket } =
					agencySitePerformanceBackendRequestDetailRoute.useSearch();
				return (
					<d.default siteSlug={ siteSlug } method={ method } route={ route } bucket={ bucket } />
				);
			},
		} )
	)
);

// `/sites/$siteSlug/monitoring` – server stats detailed view (WP.com sites only)
export const agencySiteMonitoringRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'monitoring' },
	head: () => ( { meta: [ { title: __( 'Monitoring' ) } ] } ),
	getParentRoute: () => agencySiteRoute,
	path: 'monitoring',
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/monitoring' ).then( ( d ) =>
		createLazyRoute( 'agency-site-monitoring' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);

// `/sites/$siteSlug/edge-rules` – gated on the Edge rules hosting feature inside the page
const agencySiteEdgeRulesRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'edgeRules' },
	head: () => ( { meta: [ { title: __( 'Edge rules' ) } ] } ),
	getParentRoute: () => agencySiteRoute,
	path: 'edge-rules',
} );

const agencySiteEdgeRulesIndexRoute = createRoute( {
	getParentRoute: () => agencySiteEdgeRulesRoute,
	path: '/',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( hasHostingFeature( site, HostingFeatures.EDGE_RULES ) ) {
			queryClient.prefetchQuery( siteEdgeRulesQuery( site.ID ) );
		}
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/edge-rules' ).then( ( d ) =>
		createLazyRoute( 'agency-site-edge-rules' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);

const agencySiteEdgeRulesAddRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Add edge rule' ) } ] } ),
	getParentRoute: () => agencySiteEdgeRulesRoute,
	path: 'add',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( hasHostingFeature( site, HostingFeatures.EDGE_RULES ) ) {
			queryClient.prefetchQuery( siteEdgeRuleCatalogQuery( site.ID ) );
		}
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/edge-rules/add' ).then( ( d ) =>
		createLazyRoute( 'agency-site-edge-rules-add' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);

const agencySiteEdgeRulesEditRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Edit edge rule' ) } ] } ),
	getParentRoute: () => agencySiteEdgeRulesRoute,
	path: '$ruleId/edit',
	parseParams: ( params ) => ( {
		ruleId: Number( params.ruleId ),
	} ),
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( hasHostingFeature( site, HostingFeatures.EDGE_RULES ) ) {
			queryClient.prefetchQuery( siteEdgeRuleCatalogQuery( site.ID ) );
			queryClient.prefetchQuery( siteEdgeRulesQuery( site.ID ) );
		}
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/edge-rules/rule/edit' ).then( ( d ) =>
		createLazyRoute( 'agency-site-edge-rules-edit' )( {
			component: () => {
				const { siteSlug, ruleId } = agencySiteEdgeRulesEditRoute.useParams();
				return <d.default siteSlug={ siteSlug } ruleId={ ruleId } />;
			},
		} )
	)
);

// `/sites/$siteSlug/deployments` – layout gating on the Deployments hosting feature
const agencySiteDeploymentsRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'deployments' },
	head: () => ( { meta: [ { title: __( 'Deployments' ) } ] } ),
	getParentRoute: () => agencySiteRoute,
	path: 'deployments',
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/deployments/layout' ).then( ( d ) =>
		createLazyRoute( 'agency-site-deployments' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);

const agencySiteDeploymentsListRoute = createRoute( {
	getParentRoute: () => agencySiteDeploymentsRoute,
	path: '/',
	validateSearch: validateDeploymentsSearch,
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		queryClient.prefetchQuery( codeDeploymentsQuery( site.ID ) );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/deployments' ).then( ( d ) =>
		createLazyRoute( 'agency-site-deployments-list' )( {
			component: () => (
				<d.default
					siteSlug={ agencySiteRoute.useParams().siteSlug }
					search={ agencySiteDeploymentsListRoute.useSearch() }
				/>
			),
		} )
	)
);

// `/sites/$siteSlug/settings` – settings hub, mirroring the dotcom dashboard's settings tree
export const agencySiteSettingsRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settings' },
	head: () => ( { meta: [ { title: __( 'Settings' ) } ] } ),
	getParentRoute: () => agencySiteRoute,
	path: 'settings',
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		// Keep the router in sync with the sidebar, which only offers Settings
		// to users with manage_options on the site.
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( ! site.capabilities?.manage_options ) {
			throw redirectAsNotAllowed( { to: `/sites/${ siteSlug }` } );
		}
	},
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );

		queryClient.prefetchQuery( siteCurrentPlanQuery( site.ID ) );
		await Promise.all( [
			queryClient.ensureQueryData( siteSettingsQuery( site.ID ) ),
			hasHostingFeature( site, HostingFeatures.PRIMARY_DATA_CENTER ) &&
				queryClient.ensureQueryData( sitePrimaryDataCenterQuery( site.ID ) ),
			prefetchApmAccess(),
		] );
	},
} );

const agencySiteSettingsIndexRoute = createRoute( {
	getParentRoute: () => agencySiteSettingsRoute,
	path: '/',
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);

export const agencySiteSettingsSiteVisibilityRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsGeneralDotcomSiteVisibility' },
	head: () => ( { meta: [ { title: __( 'Site visibility' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
	path: 'site-visibility',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );

		await Promise.all( [
			queryClient.ensureQueryData( siteSettingsQuery( site.ID ) ),
			queryClient.ensureQueryData( domainsQuery() ),
			site.is_coming_soon &&
				hasPlanFeature( site, DotcomFeatures.SITE_PREVIEW_LINKS ) &&
				queryClient.ensureQueryData( sitePreviewLinksQuery( site.ID ) ),
		] );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/site-visibility' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-site-visibility' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);

const agencySiteSettingsAIToolsRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsGeneralAITools' },
	head: () => ( { meta: [ { title: __( 'AI tools' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
	path: 'ai-tools',
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		if ( ! isEnabled( 'wordpress-ai-tools' ) ) {
			throw redirectAsNotAllowed( { to: agencySiteSettingsRoute.fullPath, params: { siteSlug } } );
		}

		if ( cause === 'enter' ) {
			await redirectIfTwoStepReauthRequired();
		}
	},
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		const pluginStatus = await queryClient.ensureQueryData( bigSkyPluginQuery( site.ID ) );

		if ( pluginStatus?.available ) {
			queryClient.prefetchQuery( sitePostByEmailSettingsQuery( site ) );
		}

		await queryClient.ensureQueryData( userSettingsQuery() );
	},
} );

const agencySiteSettingsAIToolsIndexRoute = createRoute( {
	getParentRoute: () => agencySiteSettingsAIToolsRoute,
	path: '/',
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/ai-tools' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-ai-tools' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);

function redirectAgencySiteAiToolsSubpageToHub( {
	cause,
	params: { siteSlug },
}: {
	cause: string;
	params: { siteSlug: string };
} ) {
	if ( cause === 'preload' ) {
		return;
	}
	if ( ! isEnabled( 'mcp-settings' ) ) {
		throw dashboardRedirect( {
			to: agencySiteSettingsAIToolsIndexRoute.fullPath,
			params: { siteSlug },
		} );
	}
}

const agencySiteSettingsAIToolsReadRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Read' ) } ] } ),
	getParentRoute: () => agencySiteSettingsAIToolsRoute,
	path: 'read',
	beforeLoad: redirectAgencySiteAiToolsSubpageToHub,
	loader: async ( { params: { siteSlug } } ) => {
		await Promise.all( [
			queryClient.ensureQueryData( userSettingsQuery() ),
			queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) ),
		] );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/ai-tools/read' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-ai-tools-read' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);

const agencySiteSettingsAIToolsWriteRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Write' ) } ] } ),
	getParentRoute: () => agencySiteSettingsAIToolsRoute,
	path: 'write',
	beforeLoad: redirectAgencySiteAiToolsSubpageToHub,
	loader: async ( { params: { siteSlug } } ) => {
		await Promise.all( [
			queryClient.ensureQueryData( userSettingsQuery() ),
			queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) ),
		] );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/ai-tools/write' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-ai-tools-write' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);

const agencySiteSettingsAIToolsSetupRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Connect AI agent' ) } ] } ),
	getParentRoute: () => agencySiteSettingsAIToolsRoute,
	path: 'setup',
	beforeLoad: redirectAgencySiteAiToolsSubpageToHub,
	loader: async ( { params: { siteSlug } } ) => {
		await Promise.all( [
			queryClient.ensureQueryData( userSettingsQuery() ),
			queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) ),
		] );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/ai-tools/setup' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-ai-tools-setup' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);

const agencySiteSettingsRedirectRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsGeneralRedirect' },
	head: () => ( { meta: [ { title: __( 'Site Redirect' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
	path: 'site-redirect',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		return await Promise.all( [
			queryClient.ensureQueryData( productsQuery() ),
			queryClient.ensureQueryData( siteRedirectQuery( site.ID ) ),
		] );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/site-redirect' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-redirect' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);

const agencySiteSettingsSubscriptionGiftingRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsGeneral' },
	head: () => ( { meta: [ { title: __( 'Accept a gift subscription' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
	path: 'subscription-gifting',
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( ! hasPlanFeature( site, DotcomFeatures.SUBSCRIPTION_GIFTING ) ) {
			throw redirectAsNotAllowed( { to: agencySiteSettingsRoute.fullPath, params: { siteSlug } } );
		}
	},
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		await queryClient.ensureQueryData( siteSettingsQuery( site.ID ) );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/subscription-gifting' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-subscription-gifting' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);

const agencySiteSettingsAgencyRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsGeneral' },
	head: () => ( { meta: [ { title: __( 'Agency settings' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
	path: 'agency',
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( site.is_wpcom_atomic ) {
			const agencyBlog = await queryClient.ensureQueryData( siteAgencyBlogQuery( site.ID ) );
			if ( ! agencyBlog ) {
				throw redirectAsNotAllowed( {
					to: agencySiteSettingsRoute.fullPath,
					params: { siteSlug },
				} );
			}
		}
	},
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( site.is_wpcom_atomic ) {
			await queryClient.ensureQueryData( siteAgencyBlogQuery( site.ID ) );
		}
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/agency' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-agency' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);

const agencySiteSettingsHundredYearPlanRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsGeneral' },
	head: () => ( { meta: [ { title: __( 'Control your legacy' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
	path: 'hundred-year-plan',
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( ! canViewHundredYearPlanSettings( site ) ) {
			throw redirectAsNotAllowed( { to: agencySiteSettingsRoute.fullPath, params: { siteSlug } } );
		}
	},
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		await queryClient.ensureQueryData( siteSettingsQuery( site.ID ) );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/hundred-year-plan' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-hundred-year-plan' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);

const agencySiteSettingsWordPressRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsServer' },
	head: () => ( { meta: [ { title: 'WordPress' } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
	path: 'wordpress',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( canSwitchWordPressVersion( site ) ) {
			// Fire-and-forget the track versions so a slow site or wp.org
			// doesn't hang navigation; the component suspends on them via
			// useSuspenseQuery and falls back to the route's Suspense boundary.
			queryClient.prefetchQuery( siteWordPressTrackVersionsQuery( site.ID ) );
			await Promise.all( [
				queryClient.ensureQueryData( siteWordPressVersionQuery( site.ID ) ),
				// Settles even if the request fails, so the page then shows the generic beta notice.
				queryClient.prefetchQuery( siteWordPressPrereleaseQuery( site.ID ) ),
			] );
		}
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/wordpress' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-wordpress' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);

const agencySiteSettingsPHPRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsServer' },
	head: () => ( { meta: [ { title: 'PHP' } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
	path: 'php',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( hasHostingFeature( site, HostingFeatures.PHP ) ) {
			await queryClient.ensureQueryData( sitePHPVersionQuery( site.ID ) );
		}
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/php' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-php' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);

const agencySiteSettingsSftpSshRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsServer' },
	head: () => ( { meta: [ { title: __( 'SFTP/SSH' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
	path: 'sftp-ssh',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( hasHostingFeature( site, HostingFeatures.SFTP ) ) {
			queryClient.prefetchQuery( siteSftpUsersQuery( site.ID ) );
		}
		if ( hasHostingFeature( site, HostingFeatures.SSH ) ) {
			queryClient.prefetchQuery( siteSshAccessStatusQuery( site.ID ) );
		}
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/sftp-ssh' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-sftp-ssh' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);

const agencySiteSettingsCrontabRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Cron' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
	path: 'crontab',
} );

const agencySiteSettingsCrontabIndexRoute = createRoute( {
	getParentRoute: () => agencySiteSettingsCrontabRoute,
	path: '/',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( hasHostingFeature( site, HostingFeatures.SSH ) ) {
			queryClient.prefetchQuery( siteCrontabsQuery( site.ID ) );
		}
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/crontab' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-crontab' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);

const agencySiteSettingsCrontabAddRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Add Scheduled Job' ) } ] } ),
	getParentRoute: () => agencySiteSettingsCrontabRoute,
	path: 'add',
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/crontab/add' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-crontab-add' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);

const agencySiteSettingsCrontabEditRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Edit scheduled job' ) } ] } ),
	getParentRoute: () => agencySiteSettingsCrontabRoute,
	path: '$cronId/edit',
	parseParams: ( params ) => ( {
		cronId: Number( params.cronId ),
	} ),
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		await queryClient.ensureQueryData( siteCrontabsQuery( site.ID ) );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/crontab/cron/edit' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-crontab-edit' )( {
			component: () => {
				const { siteSlug, cronId } = agencySiteSettingsCrontabEditRoute.useParams();
				return <d.default siteSlug={ siteSlug } cronId={ cronId } />;
			},
		} )
	)
);

const agencySiteSettingsRepositoriesRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsServer' },
	head: () => ( { meta: [ { title: __( 'Repositories' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
	path: 'repositories',
} );

const agencySiteSettingsRepositoriesIndexRoute = createRoute( {
	getParentRoute: () => agencySiteSettingsRepositoriesRoute,
	path: '/',
	loader: async ( { params: { siteSlug } } ) => {
		queryClient.prefetchQuery( githubInstallationsQuery() );
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		queryClient.prefetchQuery( codeDeploymentsQuery( site.ID ) );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/repositories' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-repositories' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);

const agencySiteSettingsRepositoriesConnectRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Connect repository' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRepositoriesRoute,
	path: 'connect',
	loader: () => {
		queryClient.prefetchQuery( githubInstallationsQuery() );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/repositories/connect' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-repositories-connect' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);

const agencySiteSettingsRepositoriesManageRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Configure repository' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRepositoriesRoute,
	path: 'manage/$deploymentId',
	parseParams: ( params ) => ( {
		deploymentId: Number( params.deploymentId ),
	} ),
	loader: async ( { params: { siteSlug, deploymentId } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		await queryClient.ensureQueryData( codeDeploymentQuery( site.ID, deploymentId ) );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/repositories/manage/deployment' ).then(
		( d ) =>
			createLazyRoute( 'agency-site-settings-repositories-manage' )( {
				component: () => {
					const { siteSlug, deploymentId } = agencySiteSettingsRepositoriesManageRoute.useParams();
					return <d.default siteSlug={ siteSlug } deploymentId={ deploymentId } />;
				},
			} )
	)
);

const agencySiteSettingsDatabaseRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsServer' },
	head: () => ( { meta: [ { title: __( 'Database' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
	path: 'database',
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/database' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-database' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);

const agencySiteSettingsPrimaryDataCenterRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsServer' },
	head: () => ( { meta: [ { title: __( 'Primary data center' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
	path: 'primary-data-center',
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( hasHostingFeature( site, HostingFeatures.PRIMARY_DATA_CENTER ) ) {
			const primaryDataCenter = await queryClient.ensureQueryData(
				sitePrimaryDataCenterQuery( site.ID )
			);
			if ( primaryDataCenter ) {
				return;
			}
		}

		throw redirectAsNotAllowed( { to: agencySiteSettingsRoute.fullPath, params: { siteSlug } } );
	},
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		await queryClient.ensureQueryData( sitePrimaryDataCenterQuery( site.ID ) );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/primary-data-center' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-primary-data-center' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);

const agencySiteSettingsStaticFile404Route = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsServer' },
	head: () => ( { meta: [ { title: __( 'Handling requests for nonexistent assets' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
	path: 'static-file-404',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( hasHostingFeature( site, HostingFeatures.STATIC_FILE_404 ) ) {
			await queryClient.ensureQueryData( siteStaticFile404SettingQuery( site.ID ) );
		}
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/static-file-404' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-static-file-404' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);

const agencySiteSettingsCachingRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsServer' },
	head: () => ( { meta: [ { title: __( 'Caching' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
	path: 'caching',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( hasHostingFeature( site, HostingFeatures.CACHING ) ) {
			await queryClient.ensureQueryData( siteEdgeCacheStatusQuery( site.ID ) );
		}
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/caching' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-caching' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);

const agencySiteSettingsApmRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsServer' },
	head: () => ( { meta: [ { title: __( 'Application Performance Monitoring' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
	path: 'apm',
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}
		if ( ! ( await canViewApm() ) ) {
			throw redirectAsNotAllowed( {
				to: agencySiteSettingsRoute.fullPath,
				params: { siteSlug },
			} );
		}
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/apm' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-apm' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);

const agencySiteSettingsWebApplicationFirewallRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsSecurity' },
	head: () => ( { meta: [ { title: __( 'Web Application Firewall (WAF)' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
	path: 'web-application-firewall',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( hasHostingFeature( site, HostingFeatures.SECURITY_SETTINGS ) ) {
			await Promise.all( [
				queryClient.ensureQueryData( siteJetpackModulesQuery( site.ID ) ),
				queryClient.ensureQueryData( siteJetpackSettingsQuery( site.ID ) ),
			] );
		}
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/web-application-firewall' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-web-application-firewall' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);

const agencySiteSettingsWpcomLoginRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsSecurity' },
	head: () => ( { meta: [ { title: __( 'WordPress.com login' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
	path: 'wpcom-login',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( hasHostingFeature( site, HostingFeatures.SECURITY_SETTINGS ) ) {
			await Promise.all( [
				queryClient.ensureQueryData( siteJetpackModulesQuery( site.ID ) ),
				queryClient.ensureQueryData( siteJetpackSettingsQuery( site.ID ) ),
			] );
		}
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/wpcom-login' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-wpcom-login' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);

const agencySiteSettingsDefensiveModeRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsSecurity' },
	head: () => ( { meta: [ { title: __( 'Defensive mode' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
	path: 'defensive-mode',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( hasHostingFeature( site, HostingFeatures.DEFENSIVE_MODE ) ) {
			await queryClient.ensureQueryData( siteDefensiveModeSettingsQuery( site.ID ) );
		}
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/defensive-mode' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-defensive-mode' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);

const agencySiteSettingsTransferSiteRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Transfer site' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
	path: 'transfer-site',
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		const user = queryClient.getQueryData< User >( AUTH_QUERY_KEY );
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( ! user || ! canTransferSite( site, user ) ) {
			throw redirectAsNotAllowed( { to: agencySiteSettingsRoute.fullPath, params: { siteSlug } } );
		}
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/transfer-site' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-transfer-site' )( {
			component: () => (
				<d.default siteSlug={ agencySiteRoute.useParams().siteSlug } context="dashboard_v2" />
			),
		} )
	)
);

export const createAgencyRoutes = () => [
	agencyTeamAcceptInviteRoute,
	agencyRoute.addChildren( [
		agencyOverviewRoute,
		agencyTiersRoute,
		agencyAmplifyRoute.addChildren( [ agencyAmplifyOverviewRoute ] ),
		agencyAmplifyLegacyRedirectRoute,
		agencyAmplifyLegacySubpageRedirectRoute,
		agencyPartnerDirectoryRoute.addChildren( [
			agencyPartnerDirectoryIndexRoute,
			agencyPartnerDirectoryExpertiseRoute,
			agencyPartnerDirectoryDetailsRoute,
			agencyPartnerDirectoryLeadMatchingRoute.addChildren( [
				agencyPartnerDirectoryLeadMatchingIndexRoute,
				agencyPartnerDirectoryLeadMatchingPreferencesRoute,
			] ),
		] ),
		marketplaceRoute,
		marketplaceHostingRoute.addChildren( [
			marketplaceHostingIndexRoute,
			marketplaceHostingWpcomRoute,
			marketplaceHostingPressableRoute,
			marketplaceHostingVipRoute,
			marketplaceHostingReferEnterpriseRoute,
			marketplaceHostingReferPremiumRoute,
		] ),
		marketplaceProductsRoute,
		marketplaceReferralCheckoutRoute,
		marketplacePurchasesRoute.addChildren( [
			marketplacePurchasesIndexRoute,
			marketplacePurchasesCrmDownloadsRoute,
		] ),
		exclusiveOffersRoute,
		learnRoute,
		devToolsRoute,
		mcpRoute.addChildren( [
			mcpOverviewRoute,
			mcpReadToolsRoute,
			mcpWriteToolsRoute,
			mcpStarterPromptsRoute,
			mcpConnectRoute,
		] ),
		agencySitesRoute,
		agencyTeamRoute,
		agencyDashboardOptInRoute,
		earnReferralsRoute,
		earnWooPaymentsRoute,
		earnWooPaymentsSetupRoute,
		earnMigrationsRoute,
		earnPayoutSettingsRoute,
		earnReferralRoute.addChildren( [
			earnReferralOverviewRoute,
			earnReferralOrdersRoute,
			earnReferralPurchasesRoute,
		] ),
		agencySiteRoute.addChildren( [
			agencySiteOverviewRoute,
			agencySiteBackupsRoute.addChildren( [
				agencySiteBackupsIndexRoute,
				agencySiteBackupDetailRoute.addChildren( [
					agencySiteBackupDetailIndexRoute,
					agencySiteBackupRestoreRoute,
					agencySiteBackupDownloadRoute,
				] ),
			] ),
			agencySiteScanRoute.addChildren( [
				agencySiteScanIndexRoute,
				agencySiteScanActiveRoute,
				agencySiteScanHistoryRoute,
			] ),
			agencySitePerformanceRoute.addChildren( [
				agencySitePerformanceIndexRoute,
				agencySitePerformanceFrontendRoute,
				agencySitePerformanceBackendRoute.addChildren( [
					agencySitePerformanceBackendIndexRoute,
					agencySitePerformanceBackendTransactionsRoute,
					agencySitePerformanceBackendWordPressRoute,
					agencySitePerformanceBackendDatabaseRoute,
					agencySitePerformanceBackendExternalRequestsRoute,
					agencySitePerformanceBackendRequestDetailRoute,
				] ),
			] ),
			agencySiteMonitoringRoute,
			agencySiteLogsRoute.addChildren( [ agencySiteLogsIndexRoute, agencySiteActivityRoute ] ),
			...( isEnabled( 'hosting/edge-rules' )
				? [
						agencySiteEdgeRulesRoute.addChildren( [
							agencySiteEdgeRulesIndexRoute,
							agencySiteEdgeRulesAddRoute,
							agencySiteEdgeRulesEditRoute,
						] ),
					]
				: [] ),
			agencySiteDeploymentsRoute.addChildren( [ agencySiteDeploymentsListRoute ] ),
			agencySiteSettingsRoute.addChildren( [
				agencySiteSettingsIndexRoute,
				agencySiteSettingsTransferSiteRoute,

				// General
				agencySiteSettingsSiteVisibilityRoute,
				agencySiteSettingsAIToolsRoute.addChildren( [
					agencySiteSettingsAIToolsIndexRoute,
					agencySiteSettingsAIToolsReadRoute,
					agencySiteSettingsAIToolsWriteRoute,
					agencySiteSettingsAIToolsSetupRoute,
				] ),
				agencySiteSettingsSubscriptionGiftingRoute,
				agencySiteSettingsAgencyRoute,
				agencySiteSettingsHundredYearPlanRoute,
				agencySiteSettingsRedirectRoute,

				// Server
				agencySiteSettingsWordPressRoute,
				agencySiteSettingsPHPRoute,
				agencySiteSettingsSftpSshRoute,
				agencySiteSettingsCrontabRoute.addChildren( [
					agencySiteSettingsCrontabIndexRoute,
					agencySiteSettingsCrontabAddRoute,
					agencySiteSettingsCrontabEditRoute,
				] ),
				agencySiteSettingsRepositoriesRoute.addChildren( [
					agencySiteSettingsRepositoriesIndexRoute,
					agencySiteSettingsRepositoriesConnectRoute,
					agencySiteSettingsRepositoriesManageRoute,
				] ),
				agencySiteSettingsDatabaseRoute,
				agencySiteSettingsPrimaryDataCenterRoute,
				agencySiteSettingsStaticFile404Route,
				agencySiteSettingsCachingRoute,
				...( isEnabled( 'performance/apm' ) ? [ agencySiteSettingsApmRoute ] : [] ),

				// Security
				agencySiteSettingsWebApplicationFirewallRoute,
				agencySiteSettingsWpcomLoginRoute,
				agencySiteSettingsDefensiveModeRoute,
			] ),
		] ),
	] ),
];

function isOnAgencySiteOverviewRoute( routeId: string | undefined ) {
	return routeId === agencySiteOverviewRoute.id;
}
