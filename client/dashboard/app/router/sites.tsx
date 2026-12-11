import { HostingFeatures, DotcomFeatures, LogType } from '@automattic/api-core';
import {
	bigSkyPluginQuery,
	bulkDomainUpdateStatusQuery,
	domainsQuery,
	userSettingsQuery,
	codeDeploymentQuery,
	codeDeploymentsQuery,
	githubInstallationsQuery,
	hasDeletedSitesQuery,
	isAutomatticianQuery,
	productsQuery,
	rawUserPreferencesQuery,
	siteLastFiveActivityLogEntriesQuery,
	siteBackupActivityLogEntriesQuery,
	siteBackupActivityLogGroupCountsQuery,
	siteBackupsQuery,
	siteAgencyBlogQuery,
	siteLastBackupQuery,
	siteEdgeCacheStatusQuery,
	siteDefensiveModeSettingsQuery,
	siteDifmWebsiteContentQuery,
	siteDomainsQuery,
	siteJetpackModulesQuery,
	siteJetpackSettingsQuery,
	siteMediaStorageQuery,
	sitePHPVersionQuery,
	sitePostByEmailSettingsQuery,
	siteCurrentPlanQuery,
	sitePlansQuery,
	siteBySlugQuery,
	siteLatestAtomicTransferQuery,
	siteByIdQuery,
	siteAdminBarQuery,
	siteAdminMenuQuery,
	siteCrontabsQuery,
	siteEdgeRuleCatalogQuery,
	siteEdgeRulesQuery,
	sitePreviewLinksQuery,
	sitePrimaryDataCenterQuery,
	sitePurchasesQuery,
	siteRedirectQuery,
	siteScanQuery,
	siteSettingsQuery,
	siteSftpUsersQuery,
	siteSshAccessStatusQuery,
	siteStaticFile404SettingQuery,
	siteWordPressPrereleaseQuery,
	siteWordPressTrackVersionsQuery,
	siteWordPressVersionQuery,
	staticSiteImportSessionQuery,
	wowFunnelPendingQuery,
	queryClient,
} from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { isSupportSession } from '@automattic/calypso-support-session';
import { createLazyRoute, createRoute, lazyRouteComponent, notFound } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { isFrustrationPrototypeEnabled } from '../../frustration-led/utils';
import { isOffersPrototypeEnabled } from '../../offers/utils';
import {
	canViewApm,
	hasBackendAccess,
	prefetchApmAccess,
} from '../../sites/apm/utils/backend-access';
import { validateDeploymentsSearch } from '../../sites/deployments/utils/deployments-search';
import { canViewHundredYearPlanSettings } from '../../sites/hundred-year-plan/utils';
import { isInJetpackCriticalErrorState } from '../../sites/jetpack-critical-error/utils';
import { VALUES_SEVERITY } from '../../sites/logs/dataviews/constants';
import { validatePerformanceFrontendSearch } from '../../sites/performance/utils';
import { canTransferSite } from '../../sites/site-actions/utils';
import { ensureSiteCopyCompletedNoticeData } from '../../sites/site-copy/utils';
import { ensureSiteExpiryNoticeData } from '../../sites/site-expiry-notice/utils/ensure-site-expiry-notice-data';
import {
	isAwaitingAtomicTransfer,
	mayBeAwaitingAtomicTransfer,
} from '../../sites/utils/atomic-transfers';
import { getSiteTypeFeatureSupports } from '../../sites/utils/type-feature-support';
import { couldBeUnpaidFunnelSite } from '../../sites/utils/wow-funnel';
import { canSwitchWordPressVersion } from '../../sites/wordpress-version/utils';
import { validateDataViewsSearch } from '../../utils/dataviews-search';
import { validateDateRangeSearch } from '../../utils/date-range-search';
import {
	getActivityLogHiddenGroups,
	hasHostingFeature,
	hasPlanFeature,
} from '../../utils/site-features';
import { getSiteDisplayName } from '../../utils/site-name';
import { canManageSite, isSiteMember, SitePermissionError } from '../../utils/site-permissions';
import { hasSiteTrialEnded } from '../../utils/site-plan';
import {
	getSiteMigrationState,
	isAssistedWordPressMigration,
	isWordPressMigration,
	shouldShowMigrationOverview,
} from '../../utils/site-status';
import { isSelfHostedJetpackConnected } from '../../utils/site-types';
import { userHasNoLiveSites } from '../../utils/user';
import { AUTH_QUERY_KEY } from '../auth';
import {
	dashboardRedirect,
	redirectAsNotAllowed,
	redirectIfTwoStepReauthRequired,
} from './redirect';
import { rootRoute } from './root';
import type { SitesSearch } from '../../app-dotcom/routes/sites';
import type { SiteDomainsSearch } from '../../app-dotcom/routes/sites/site/domains';
import type { SitePlansSearch } from '../../app-dotcom/routes/sites/site/plans';
import type { DifmOfferSearch } from '../../sites/difm/components/difm-offer-card/thank-you';
import type { MigrationCompletedSearch } from '../../sites/migration/components/migration-completed-notice';
import type { StaticSiteImportSearch } from '../../sites/static-site-import/types';
import type { AppConfig } from '../context';
import type { DifmWebsiteContentResponse, Site, User } from '@automattic/api-core';
import type { AnyRoute } from '@tanstack/react-router';

export const sitesRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Sites' ),
			},
		],
	} ),
	getParentRoute: () => rootRoute,
	path: 'sites',
	validateSearch: ( search ): SitesSearch => ( {
		...validateDataViewsSearch( search ),
		restored: search.restored ? true : undefined,
		is_deleted: typeof search.is_deleted === 'boolean' ? search.is_deleted : undefined,
	} ),
	loader: async () => {
		const user = queryClient.getQueryData< User >( AUTH_QUERY_KEY );
		await Promise.all( [
			queryClient.ensureQueryData( isAutomatticianQuery() ),
			queryClient.ensureQueryData( rawUserPreferencesQuery() ),
			// Settle the deleted-sites check before first paint.
			userHasNoLiveSites( user ) && queryClient.ensureQueryData( hasDeletedSitesQuery() ),
		] );
	},
} );

/**
 * While a site turns Atomic, `/sites/<slug>` reports it without its owner's capabilities for a
 * minute or two. Asks the site's transfer whether that is why.
 */
async function isOwnerAwaitingAtomicTransfer( site: Site ) {
	const userId = queryClient.getQueryData< User >( AUTH_QUERY_KEY )?.ID;
	if ( ! mayBeAwaitingAtomicTransfer( site, userId ) ) {
		return false;
	}
	try {
		const transfer = await queryClient.fetchQuery( siteLatestAtomicTransferQuery( site.ID ) );
		return isAwaitingAtomicTransfer( site, userId, transfer );
	} catch {
		return false;
	}
}

const SiteError = lazyRouteComponent( () => import( '../../app-dotcom/routes/sites/site/error' ) );

export const siteRoute = createRoute( {
	head: ( { loaderData }: { loaderData?: { site: Site } } ) => ( {
		meta: [
			{
				title: loaderData && getSiteDisplayName( loaderData.site ),
			},
		],
	} ),
	getParentRoute: () => rootRoute,
	path: 'sites/$siteSlug',
	beforeLoad: async ( { cause, params: { siteSlug }, location, matches } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		let site;
		try {
			site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		} catch ( e ) {
			// Do nothing and propagate the error through the loader function.
			return;
		}

		// While the site turns Atomic, its owner keeps its pages: their capabilities come back with it.
		if ( ! canManageSite( site ) && ! ( await isOwnerAwaitingAtomicTransfer( site ) ) ) {
			if ( isSiteMember( site ) ) {
				throw new SitePermissionError();
			}
			throw notFound();
		}

		const overviewUrl = `/sites/${ siteSlug }`;
		const criticalErrorUrl = `/sites/${ siteSlug }/critical-error`;
		const isOnCriticalErrorPage = location.pathname.endsWith( criticalErrorUrl );

		if (
			isSelfHostedJetpackConnected( site ) &&
			! location.pathname.endsWith( overviewUrl ) &&
			! isOnCriticalErrorPage
		) {
			throw redirectAsNotAllowed( { to: overviewUrl } );
		}

		const allowsInaccessibleJetpack = matches.some(
			( match ) => match.staticData?.availableToInaccessibleJetpackSites
		);

		// Only intercept the overview entry point — other inaccessible-Jetpack-allowed
		// routes (domains, etc.) should remain reachable.
		if ( isInJetpackCriticalErrorState( site ) && isOnOverviewRoute( matches.at( -1 )?.routeId ) ) {
			throw dashboardRedirect( { to: criticalErrorUrl } );
		}

		if ( site.__inaccessible_jetpack_error && ! allowsInaccessibleJetpack ) {
			throw dashboardRedirect( { to: overviewUrl } );
		}

		const trialExpiredUrl = `/sites/${ siteSlug }/trial-ended`;
		if ( hasSiteTrialEnded( site ) && ! location.pathname.includes( trialExpiredUrl ) ) {
			throw dashboardRedirect( { to: trialExpiredUrl } );
		}

		const difmUrl = `/sites/${ siteSlug }/site-building-in-progress`;
		const difmAllowedRoutes = getDifmLiteAllowedRoutes();
		if (
			site.options?.is_difm_lite_in_progress &&
			! isSupportSession() &&
			! matches.some( ( match ) => difmAllowedRoutes.includes( match.routeId ) )
		) {
			throw dashboardRedirect( { to: difmUrl } );
		}

		const migrationUrl = `/sites/${ siteSlug }/migration-overview`;
		if (
			shouldShowMigrationOverview( site ) &&
			! isSupportSession() &&
			! location.pathname.includes( migrationUrl )
		) {
			throw dashboardRedirect( { to: migrationUrl } );
		}

		// Check site type support for matched routes
		const siteTypeSupports = getSiteTypeFeatureSupports( site );
		for ( const match of matches ) {
			const required = match.staticData?.requiresSiteTypeSupport;
			if ( required && ! siteTypeSupports[ required ] ) {
				throw redirectAsNotAllowed( { to: `/sites/${ siteSlug }` } );
			}
		}
	},
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		const otherEnvironmentSiteId = site.is_wpcom_staging_site
			? site.options?.wpcom_production_blog_id
			: site.options?.wpcom_staging_blog_ids?.[ 0 ];

		queryClient.prefetchQuery( siteAdminMenuQuery( site.ID ) );
		queryClient.prefetchQuery( siteAdminBarQuery( site.ID ) );

		if ( otherEnvironmentSiteId ) {
			queryClient.prefetchQuery( siteByIdQuery( otherEnvironmentSiteId ) );
		}

		await Promise.all( [
			queryClient.ensureQueryData( rawUserPreferencesQuery() ),
			// Settles the plan-expiry notice before paint so it can outrank page notices.
			ensureSiteExpiryNoticeData( site ),
		] );

		return { site };
	},
	errorComponent: ( { error } ) => (
		<SiteError error={ error } siteSlug={ siteRoute.useParams().siteSlug } />
	),
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/layout' ).then( ( d ) =>
		createLazyRoute( 'site' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteOverviewRoute = createRoute( {
	staticData: { availableToInaccessibleJetpackSites: true },
	getParentRoute: () => siteRoute,
	path: '/',
	validateSearch: (
		search
	): StaticSiteImportSearch & DifmOfferSearch & MigrationCompletedSearch => {
		const asString = ( value: unknown ) => ( typeof value === 'string' ? value : undefined );
		return {
			importSessionId: asString( search.importSessionId ),
			from: asString( search.from ),
			platform: asString( search.platform ),
			// The router reads `launch=true` as a boolean; a hand-typed string still counts.
			launch: search.launch === true || search.launch === 'true' ? true : undefined,
			difmOffer:
				search.difmOffer === 'purchased' || search.difmOffer === 'open'
					? search.difmOffer
					: undefined,
			source: asString( search.source ),
			migration: search.migration === 'completed' ? 'completed' : undefined,
		};
	},
	loaderDeps: ( { search: { importSessionId } } ) => ( { importSessionId } ),
	loader: async ( { params: { siteSlug }, deps: { importSessionId }, preload } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( preload ) {
			const notGroup = getActivityLogHiddenGroups( site );
			queryClient.prefetchQuery( siteLastFiveActivityLogEntriesQuery( site.ID, notGroup ) );
			if ( hasHostingFeature( site, HostingFeatures.SCAN_SELF_SERVE ) ) {
				queryClient.prefetchQuery( siteScanQuery( site.ID ) );
			}
			if ( hasHostingFeature( site, HostingFeatures.BACKUPS_SELF_SERVE ) ) {
				queryClient.prefetchQuery( siteLastBackupQuery( site.ID ) );
			}
			if ( site.is_a4a_dev_site ) {
				queryClient.prefetchQuery( sitePreviewLinksQuery( site.ID ) );
			}

			queryClient.prefetchQuery( siteCurrentPlanQuery( site.ID ) );
			queryClient.prefetchQuery( sitePurchasesQuery( site.ID ) );
		}

		await Promise.all( [
			queryClient.ensureQueryData( rawUserPreferencesQuery() ),

			// Ensure storage specifically is loaded because the warning notice can cause a layout shift
			queryClient.ensureQueryData( siteMediaStorageQuery( site.ID ) ).catch( () => {
				// Error gets logged at ErrorBoundary.
			} ),

			ensureSiteCopyCompletedNoticeData( site ),

			// A migrated site may be an unpaid preview, which gets its own migration notice.
			isWordPressMigration( site ) &&
				couldBeUnpaidFunnelSite( site ) &&
				queryClient.ensureQueryData( { ...wowFunnelPendingQuery(), retry: false } ).catch( () => {
					// Without the lookup, the regular migration notice shows. Not retried, so it can't hold up the page.
				} ),

			// A move's progress and notices start from where the session is, not from scratch.
			importSessionId &&
				queryClient
					.ensureQueryData( staticSiteImportSessionQuery( importSessionId ) )
					.catch( () => {
						// The Overview reads the error from the query and says the move can't be shown.
					} ),
		] );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site' ).then( ( d ) =>
		createLazyRoute( 'site-overview' )( {
			component: () => (
				<d.default
					siteSlug={ siteRoute.useParams().siteSlug }
					search={ siteOverviewRoute.useSearch() }
				/>
			),
		} )
	)
);

export const siteEdgeRulesRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'edgeRules' },
	head: () => ( {
		meta: [
			{
				title: __( 'Edge rules' ),
			},
		],
	} ),
	getParentRoute: () => siteRoute,
	path: 'edge-rules',
} );

export const siteEdgeRulesIndexRoute = createRoute( {
	getParentRoute: () => siteEdgeRulesRoute,
	path: '/',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( hasHostingFeature( site, HostingFeatures.EDGE_RULES ) ) {
			queryClient.prefetchQuery( siteEdgeRulesQuery( site.ID ) );
		}
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/edge-rules' ).then( ( d ) =>
		createLazyRoute( 'site-edge-rules' )( {
			component: function SiteEdgeRules() {
				const { siteSlug } = siteRoute.useParams();
				return <d.default siteSlug={ siteSlug } />;
			},
		} )
	)
);

export const siteEdgeRulesAddRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Add edge rule' ),
			},
		],
	} ),
	getParentRoute: () => siteEdgeRulesRoute,
	path: 'add',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( hasHostingFeature( site, HostingFeatures.EDGE_RULES ) ) {
			queryClient.prefetchQuery( siteEdgeRuleCatalogQuery( site.ID ) );
		}
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/edge-rules/add' ).then( ( d ) =>
		createLazyRoute( 'site-edge-rules-add' )( {
			component: function SiteEdgeRulesAdd() {
				const { siteSlug } = siteRoute.useParams();
				return <d.default siteSlug={ siteSlug } />;
			},
		} )
	)
);

export const siteEdgeRulesEditRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Edit edge rule' ),
			},
		],
	} ),
	getParentRoute: () => siteEdgeRulesRoute,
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
		createLazyRoute( 'site-edge-rules-edit' )( {
			component: function SiteEdgeRulesEdit() {
				const { siteSlug, ruleId } = siteEdgeRulesEditRoute.useParams();
				return <d.default siteSlug={ siteSlug } ruleId={ ruleId } />;
			},
		} )
	)
);

export const siteDeploymentsRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'deployments' },
	head: () => ( {
		meta: [
			{
				title: __( 'Deployments' ),
			},
		],
	} ),
	getParentRoute: () => siteRoute,
	path: 'deployments',
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/deployments/layout' ).then( ( d ) =>
		createLazyRoute( 'site-deployments' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteDeploymentsListRoute = createRoute( {
	getParentRoute: () => siteDeploymentsRoute,
	path: '/',
	validateSearch: validateDeploymentsSearch,
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		queryClient.prefetchQuery( codeDeploymentsQuery( site.ID ) );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/deployments' ).then( ( d ) =>
		createLazyRoute( 'site-deployments-list' )( {
			component: () => (
				<d.default
					siteSlug={ siteRoute.useParams().siteSlug }
					search={ siteDeploymentsListRoute.useSearch() }
				/>
			),
		} )
	)
);

export const siteMonitoringRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'monitoring' },
	head: () => ( {
		meta: [
			{
				title: __( 'Monitoring' ),
			},
		],
	} ),
	getParentRoute: () => siteRoute,
	path: 'monitoring',
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/monitoring' ).then( ( d ) =>
		createLazyRoute( 'site-monitoring' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteLogsRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'logs', availableToInaccessibleJetpackSites: true },
	head: () => ( {
		meta: [
			{
				title: __( 'Logs' ),
			},
		],
	} ),
	getParentRoute: () => siteRoute,
	path: 'logs',
	validateSearch: validateDateRangeSearch,
} );

export const siteLogsIndexRoute = createRoute( {
	getParentRoute: () => siteLogsRoute,
	path: '/',
	beforeLoad: ( { params } ) => {
		throw dashboardRedirect( { to: `/sites/${ params.siteSlug }/logs/${ LogType.ACTIVITY }` } );
	},
} );

export const siteLogsPhpRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'PHP errors' ),
			},
		],
	} ),
	getParentRoute: () => siteLogsRoute,
	path: 'php',
	loader: loadSiteLogsRoute,
	validateSearch: ( search ): { severity?: ( typeof VALUES_SEVERITY )[ number ] } => ( {
		severity: VALUES_SEVERITY.find( ( v ) => v === search.severity ),
	} ),
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/logs' ).then( ( d ) =>
		createLazyRoute( 'site-logs-php' )( {
			component: () => (
				<d.default logType={ LogType.PHP } siteSlug={ siteRoute.useParams().siteSlug } />
			),
		} )
	)
);

export const siteLogsServerRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Web server' ),
			},
		],
	} ),
	getParentRoute: () => siteLogsRoute,
	path: 'server',
	loader: loadSiteLogsRoute,
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/logs' ).then( ( d ) =>
		createLazyRoute( 'site-logs-server' )( {
			component: () => (
				<d.default logType={ LogType.SERVER } siteSlug={ siteRoute.useParams().siteSlug } />
			),
		} )
	)
);

export const siteLogsActivityRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Activity' ),
			},
		],
	} ),
	getParentRoute: () => siteLogsRoute,
	path: 'activity',
	loader: loadSiteLogsRoute,
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/logs' ).then( ( d ) =>
		createLazyRoute( 'site-logs-activity' )( {
			component: () => (
				<d.default logType={ LogType.ACTIVITY } siteSlug={ siteRoute.useParams().siteSlug } />
			),
		} )
	)
);

export const siteScanRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'scan' },
	head: () => ( {
		meta: [
			{
				title: __( 'Scan' ),
			},
		],
	} ),
	getParentRoute: () => siteRoute,
	path: 'scan',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		await Promise.all( [
			queryClient.ensureQueryData( siteSettingsQuery( site.ID ) ),
			hasHostingFeature( site, HostingFeatures.SCAN_SELF_SERVE ) &&
				queryClient.ensureQueryData( siteScanQuery( site.ID ) ),
		] );
	},
} );

export const siteScanIndexRoute = createRoute( {
	getParentRoute: () => siteScanRoute,
	path: '/',
	beforeLoad: ( { params } ) => {
		throw dashboardRedirect( { to: `/sites/${ params.siteSlug }/scan/active` } );
	},
} );

export const siteScanActiveThreatsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Active threats' ),
			},
		],
	} ),
	getParentRoute: () => siteScanRoute,
	path: 'active',
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/scan' ).then( ( d ) =>
		createLazyRoute( 'site-scan-active-threats' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } scanTab="active" />,
		} )
	)
);

export const siteScanHistoryRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'History' ),
			},
		],
	} ),
	getParentRoute: () => siteScanRoute,
	path: 'history',
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/scan' ).then( ( d ) =>
		createLazyRoute( 'site-scan-history' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } scanTab="history" />,
		} )
	)
);

/** Offers for one site, picked from its plan. Only present with the offers prototype on. */
export const siteOffersRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Offers' ) } ] } ),
	getParentRoute: () => siteRoute,
	path: 'offers',
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/offers' ).then( ( d ) =>
		createLazyRoute( 'site-offers' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteFixRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Fix it' ) } ] } ),
	getParentRoute: () => siteRoute,
	path: 'fix/$problem',
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/fix' ).then( ( d ) =>
		createLazyRoute( 'site-fix' )( {
			component: () => {
				const { siteSlug, problem } = siteFixRoute.useParams();
				return <d.default siteSlug={ siteSlug } problem={ problem } />;
			},
		} )
	)
);

export const siteBackupsRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'backups' },
	head: () => ( {
		meta: [
			{
				title: __( 'Backups' ),
			},
		],
	} ),
	getParentRoute: () => siteRoute,
	path: 'backups',
	validateSearch: validateDateRangeSearch,
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		// Preload activity log backup-related entries and group counts.
		if ( hasHostingFeature( site, HostingFeatures.BACKUPS_SELF_SERVE ) ) {
			queryClient.prefetchQuery( siteBackupActivityLogEntriesQuery( site.ID ) );
			queryClient.prefetchQuery( siteBackupActivityLogGroupCountsQuery( site.ID ) );
		}

		await Promise.all( [
			queryClient.ensureQueryData( siteSettingsQuery( site.ID ) ),
			hasHostingFeature( site, HostingFeatures.BACKUPS_SELF_SERVE ) &&
				queryClient.ensureQueryData( siteBackupsQuery( site.ID ) ),
		] );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/backups/layout' ).then( ( d ) =>
		createLazyRoute( 'site-backups' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteBackupsIndexRoute = createRoute( {
	getParentRoute: () => siteBackupsRoute,
	path: '/',
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/backups' ).then( ( d ) =>
		createLazyRoute( 'site-backups-index' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteBackupDetailRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Backups' ),
			},
		],
	} ),
	getParentRoute: () => siteBackupsRoute,
	path: '$rewindId',
} );

export const siteBackupDetailIndexRoute = createRoute( {
	getParentRoute: () => siteBackupDetailRoute,
	path: '/',
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/backups' ).then( ( d ) =>
		createLazyRoute( 'site-backup-detail' )( {
			component: () => {
				const { siteSlug, rewindId } = siteBackupDetailRoute.useParams();
				return <d.default siteSlug={ siteSlug } rewindId={ rewindId } />;
			},
		} )
	)
);

export const siteBackupRestoreRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Site restore' ),
			},
		],
	} ),
	getParentRoute: () => siteBackupDetailRoute,
	path: 'restore',
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/backups/backup/restore' ).then( ( d ) =>
		createLazyRoute( 'site-backup-restore' )( {
			component: () => {
				const { siteSlug, rewindId } = siteBackupRestoreRoute.useParams();
				return <d.default siteSlug={ siteSlug } rewindId={ rewindId } />;
			},
		} )
	)
);

export const siteBackupDownloadRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Download backup' ),
			},
		],
	} ),
	getParentRoute: () => siteBackupDetailRoute,
	path: 'download',
	validateSearch: ( search ) => {
		const downloadId = Number( search.downloadId );
		return {
			downloadId: downloadId > 0 ? downloadId : undefined,
		};
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/backups/backup/download' ).then( ( d ) =>
		createLazyRoute( 'site-backup-download' )( {
			component: () => {
				const { siteSlug, rewindId } = siteBackupDownloadRoute.useParams();
				return (
					<d.default
						siteSlug={ siteSlug }
						rewindId={ rewindId }
						search={ siteBackupDownloadRoute.useSearch() }
					/>
				);
			},
		} )
	)
);

export const siteDomainsRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'domains', availableToInaccessibleJetpackSites: true },
	head: () => ( {
		meta: [
			{
				title: __( 'Domains' ),
			},
		],
	} ),
	getParentRoute: () => siteRoute,
	path: 'domains',
	// Deep link for Calypso's domain management page, which has no dashboard
	// equivalent for the free address and redirects here instead.
	validateSearch: ( search ): SiteDomainsSearch => ( {
		...validateDataViewsSearch( search ),
		action: search.action === 'change-site-address' ? 'change-site-address' : undefined,
	} ),
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );

		await Promise.all( [
			queryClient.ensureQueryData( domainsQuery() ),
			queryClient.ensureQueryData( siteRedirectQuery( site.ID ) ),
			queryClient.ensureQueryData( bulkDomainUpdateStatusQuery() ),
		] );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/domains' ).then( ( d ) =>
		createLazyRoute( 'site-domains' )( {
			component: () => (
				<d.default
					siteSlug={ siteRoute.useParams().siteSlug }
					search={ siteDomainsRoute.useSearch() }
				/>
			),
		} )
	)
);

export const sitePerformanceRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'performance' },
	head: () => ( {
		meta: [
			{
				title: __( 'Performance' ),
			},
		],
	} ),
	getParentRoute: () => siteRoute,
	path: 'performance',
	loader: () => prefetchApmAccess(),
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/performance/layout' ).then( ( d ) =>
		createLazyRoute( 'site-performance' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const sitePerformanceIndexRoute = createRoute( {
	getParentRoute: () => sitePerformanceRoute,
	path: '/',
	beforeLoad: ( { params } ) => {
		throw dashboardRedirect( { to: `/sites/${ params.siteSlug }/performance/frontend` } );
	},
} );

export const sitePerformanceFrontendRoute = createRoute( {
	getParentRoute: () => sitePerformanceRoute,
	path: 'frontend',
	validateSearch: validatePerformanceFrontendSearch,
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/performance/frontend' ).then( ( d ) =>
		createLazyRoute( 'site-performance-frontend' )( {
			component: () => (
				<d.default
					siteSlug={ siteRoute.useParams().siteSlug }
					search={ sitePerformanceFrontendRoute.useSearch() }
				/>
			),
		} )
	)
);

export const sitePerformanceBackendRoute = createRoute( {
	getParentRoute: () => sitePerformanceRoute,
	path: 'backend',
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}
		if ( ! ( await canViewApm() ) ) {
			throw redirectAsNotAllowed( {
				to: sitePerformanceFrontendRoute.fullPath,
				params: { siteSlug },
			} );
		}
	},
} );

async function prefetchApmAggregate( siteSlug: string ) {
	const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
	// The page shows an upsell instead of APM data on these plans.
	if ( ! hasBackendAccess( site.plan?.product_slug ) ) {
		return;
	}
	const [ { siteApmAggregateRollingQuery }, { getStoredOrDefaultTimeframe, TIMEFRAME_SECONDS } ] =
		await Promise.all( [
			import( '@automattic/api-queries' ),
			import( '../../sites/apm/utils/timeframe' ),
		] );
	const windowSec = TIMEFRAME_SECONDS[ getStoredOrDefaultTimeframe() ];
	await queryClient.ensureQueryData( siteApmAggregateRollingQuery( site.ID, windowSec ) );
}

export const sitePerformanceBackendIndexRoute = createRoute( {
	getParentRoute: () => sitePerformanceBackendRoute,
	path: '/',
	loader: ( { params: { siteSlug } } ) => prefetchApmAggregate( siteSlug ),
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/performance/backend' ).then( ( d ) =>
		createLazyRoute( 'site-performance-backend' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } tab="overview" />,
		} )
	)
);

export const sitePerformanceBackendTransactionsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Transactions' ),
			},
		],
	} ),
	getParentRoute: () => sitePerformanceBackendRoute,
	path: 'transactions',
	loader: ( { params: { siteSlug } } ) => prefetchApmAggregate( siteSlug ),
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/performance/backend' ).then( ( d ) =>
		createLazyRoute( 'site-performance-backend-transactions' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } tab="transactions" />,
		} )
	)
);

export const sitePerformanceBackendDatabaseRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Database' ),
			},
		],
	} ),
	getParentRoute: () => sitePerformanceBackendRoute,
	path: 'database',
	loader: ( { params: { siteSlug } } ) => prefetchApmAggregate( siteSlug ),
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/performance/backend' ).then( ( d ) =>
		createLazyRoute( 'site-performance-backend-database' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } tab="database" />,
		} )
	)
);

export const sitePerformanceBackendExternalRequestsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'External requests' ),
			},
		],
	} ),
	getParentRoute: () => sitePerformanceBackendRoute,
	path: 'external-requests',
	loader: ( { params: { siteSlug } } ) => prefetchApmAggregate( siteSlug ),
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/performance/backend' ).then( ( d ) =>
		createLazyRoute( 'site-performance-backend-external-requests' )( {
			component: () => (
				<d.default siteSlug={ siteRoute.useParams().siteSlug } tab="external-requests" />
			),
		} )
	)
);

export const sitePerformanceBackendWordPressRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'WordPress' ),
			},
		],
	} ),
	getParentRoute: () => sitePerformanceBackendRoute,
	path: 'wordpress',
	loader: ( { params: { siteSlug } } ) => prefetchApmAggregate( siteSlug ),
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/performance/backend' ).then( ( d ) =>
		createLazyRoute( 'site-performance-backend-wordpress' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } tab="wordpress" />,
		} )
	)
);

export const sitePerformanceBackendRequestDetailRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Request' ),
			},
		],
	} ),
	getParentRoute: () => sitePerformanceBackendRoute,
	path: 'requests',
	validateSearch: ( search ): { method: string; route: string; bucket?: string } => ( {
		method: typeof search.method === 'string' ? search.method : '',
		route: typeof search.route === 'string' ? search.route : '',
		bucket: typeof search.bucket === 'string' ? search.bucket : undefined,
	} ),
	loaderDeps: ( { search: { method, route } } ) => ( { method, route } ),
	loader: async ( { params: { siteSlug }, deps: { method, route } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		const [ { siteApmDetailQuery }, { TIMEFRAME_SECONDS, getStoredOrDefaultTimeframe } ] =
			await Promise.all( [
				import( '@automattic/api-queries' ),
				import( '../../sites/apm/utils/timeframe' ),
			] );
		const windowSec = TIMEFRAME_SECONDS[ getStoredOrDefaultTimeframe() ];
		await queryClient.ensureQueryData(
			siteApmDetailQuery( site.ID, { method, route, windowSec } )
		);
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/performance/backend/requests' ).then( ( d ) =>
		createLazyRoute( 'site-performance-backend-request-detail' )( {
			component: () => {
				const { siteSlug } = siteRoute.useParams();
				const { method, route, bucket } = sitePerformanceBackendRequestDetailRoute.useSearch();
				return (
					<d.default siteSlug={ siteSlug } method={ method } route={ route } bucket={ bucket } />
				);
			},
		} )
	)
);

export const siteSettingsRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settings' },
	head: () => ( {
		meta: [
			{
				title: __( 'Settings' ),
			},
		],
	} ),
	getParentRoute: () => siteRoute,
	path: 'settings',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );

		queryClient.prefetchQuery( siteCurrentPlanQuery( site.ID ) );

		// SFTP/SSH is the only settings page reachable while the site is broken,
		// and it doesn't need the data fetched below.
		if ( site.__inaccessible_jetpack_error ) {
			return;
		}

		await Promise.all( [
			queryClient.ensureQueryData( siteSettingsQuery( site.ID ) ),
			hasHostingFeature( site, HostingFeatures.PRIMARY_DATA_CENTER ) &&
				queryClient.ensureQueryData( sitePrimaryDataCenterQuery( site.ID ) ),
			prefetchApmAccess(),
		] );
	},
} );

export const siteSettingsIndexRoute = createRoute( {
	getParentRoute: () => siteSettingsRoute,
	path: '/',
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings' ).then( ( d ) =>
		createLazyRoute( 'site-settings' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteSettingsSiteVisibilityRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsGeneralDotcomSiteVisibility' },
	head: () => ( {
		meta: [
			{
				title: __( 'Site visibility' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsRoute,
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
		createLazyRoute( 'site-settings-site-visibility' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteSettingsAIToolsRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsGeneralAITools' },
	head: () => ( {
		meta: [
			{
				title: __( 'AI tools' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsRoute,
	path: 'ai-tools',
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		if ( ! isEnabled( 'wordpress-ai-tools' ) ) {
			throw redirectAsNotAllowed( { to: siteSettingsRoute.fullPath, params: { siteSlug } } );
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

export const siteSettingsAIToolsIndexRoute = createRoute( {
	getParentRoute: () => siteSettingsAIToolsRoute,
	path: '/',
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/ai-tools' ).then( ( d ) =>
		createLazyRoute( 'site-settings-ai-tools' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

function redirectSiteAiToolsSubpageToHub( {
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
			to: siteSettingsAIToolsIndexRoute.fullPath,
			params: { siteSlug },
		} );
	}
}

export const siteSettingsAIToolsReadRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Read' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsAIToolsRoute,
	path: 'read',
	beforeLoad: redirectSiteAiToolsSubpageToHub,
	loader: async ( { params: { siteSlug } } ) => {
		await Promise.all( [
			queryClient.ensureQueryData( userSettingsQuery() ),
			queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) ),
		] );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/ai-tools/read' ).then( ( d ) =>
		createLazyRoute( 'site-settings-ai-tools-read' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteSettingsAIToolsWriteRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Write' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsAIToolsRoute,
	path: 'write',
	beforeLoad: redirectSiteAiToolsSubpageToHub,
	loader: async ( { params: { siteSlug } } ) => {
		await Promise.all( [
			queryClient.ensureQueryData( userSettingsQuery() ),
			queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) ),
		] );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/ai-tools/write' ).then( ( d ) =>
		createLazyRoute( 'site-settings-ai-tools-write' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteSettingsAIToolsSetupRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Connect AI agent' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsAIToolsRoute,
	path: 'setup',
	beforeLoad: redirectSiteAiToolsSubpageToHub,
	loader: async ( { params: { siteSlug } } ) => {
		await Promise.all( [
			queryClient.ensureQueryData( userSettingsQuery() ),
			queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) ),
		] );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/ai-tools/setup' ).then( ( d ) =>
		createLazyRoute( 'site-settings-ai-tools-setup' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteSettingsRedirectRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsGeneralRedirect' },
	head: () => ( {
		meta: [
			{
				title: __( 'Site Redirect' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsRoute,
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
		createLazyRoute( 'site-settings-redirect' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteSettingsSubscriptionGiftingRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsGeneral' },
	head: () => ( {
		meta: [
			{
				title: __( 'Accept a gift subscription' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsRoute,
	path: 'subscription-gifting',
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( ! hasPlanFeature( site, DotcomFeatures.SUBSCRIPTION_GIFTING ) ) {
			throw redirectAsNotAllowed( { to: siteSettingsRoute.fullPath, params: { siteSlug } } );
		}
	},
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		await queryClient.ensureQueryData( siteSettingsQuery( site.ID ) );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/subscription-gifting' ).then( ( d ) =>
		createLazyRoute( 'site-settings-subscription-gifting' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteSettingsWordPressRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsServer' },
	head: () => ( {
		meta: [
			{
				title: 'WordPress',
			},
		],
	} ),
	getParentRoute: () => siteSettingsRoute,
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
		createLazyRoute( 'site-settings-wordpress' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteSettingsPHPRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsServer' },
	head: () => ( {
		meta: [
			{
				title: 'PHP',
			},
		],
	} ),
	getParentRoute: () => siteSettingsRoute,
	path: 'php',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( hasHostingFeature( site, HostingFeatures.PHP ) ) {
			await queryClient.ensureQueryData( sitePHPVersionQuery( site.ID ) );
		}
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/php' ).then( ( d ) =>
		createLazyRoute( 'site-settings-php' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteSettingsDatabaseRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsServer' },
	head: () => ( {
		meta: [
			{
				title: __( 'Database' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsRoute,
	path: 'database',
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/database' ).then( ( d ) =>
		createLazyRoute( 'site-settings-database' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteSettingsAgencyRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsGeneral' },
	head: () => ( {
		meta: [
			{
				title: __( 'Agency settings' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsRoute,
	path: 'agency',
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( site.is_wpcom_atomic ) {
			const agencyBlog = await queryClient.ensureQueryData( siteAgencyBlogQuery( site.ID ) );
			if ( ! agencyBlog ) {
				throw redirectAsNotAllowed( { to: siteSettingsRoute.fullPath, params: { siteSlug } } );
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
		createLazyRoute( 'site-settings-agency' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteSettingsHundredYearPlanRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsGeneral' },
	head: () => ( {
		meta: [
			{
				title: __( 'Control your legacy' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsRoute,
	path: 'hundred-year-plan',
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( ! canViewHundredYearPlanSettings( site ) ) {
			throw redirectAsNotAllowed( { to: siteSettingsRoute.fullPath, params: { siteSlug } } );
		}
	},
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		await queryClient.ensureQueryData( siteSettingsQuery( site.ID ) );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/hundred-year-plan' ).then( ( d ) =>
		createLazyRoute( 'site-settings-hundred-year-plan' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteSettingsPrimaryDataCenterRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsServer' },
	head: () => ( {
		meta: [
			{
				title: __( 'Primary data center' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsRoute,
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

		throw redirectAsNotAllowed( { to: siteSettingsRoute.fullPath, params: { siteSlug } } );
	},
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		await queryClient.ensureQueryData( sitePrimaryDataCenterQuery( site.ID ) );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/primary-data-center' ).then( ( d ) =>
		createLazyRoute( 'site-settings-primary-data-center' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteSettingsStaticFile404Route = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsServer' },
	head: () => ( {
		meta: [
			{
				title: __( 'Handling requests for nonexistent assets' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsRoute,
	path: 'static-file-404',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( hasHostingFeature( site, HostingFeatures.STATIC_FILE_404 ) ) {
			await queryClient.ensureQueryData( siteStaticFile404SettingQuery( site.ID ) );
		}
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/static-file-404' ).then( ( d ) =>
		createLazyRoute( 'site-settings-static-file-404' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteSettingsCachingRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsServer' },
	head: () => ( {
		meta: [
			{
				title: __( 'Caching' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsRoute,
	path: 'caching',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( hasHostingFeature( site, HostingFeatures.CACHING ) ) {
			await queryClient.ensureQueryData( siteEdgeCacheStatusQuery( site.ID ) );
		}
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/caching' ).then( ( d ) =>
		createLazyRoute( 'site-settings-caching' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteSettingsApmRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsServer' },
	head: () => ( {
		meta: [
			{
				title: __( 'Application Performance Monitoring' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsRoute,
	path: 'apm',
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}
		if ( ! ( await canViewApm() ) ) {
			throw redirectAsNotAllowed( { to: siteSettingsRoute.fullPath, params: { siteSlug } } );
		}
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/apm' ).then( ( d ) =>
		createLazyRoute( 'site-settings-apm' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteSettingsDefensiveModeRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsSecurity' },
	head: () => ( {
		meta: [
			{
				title: __( 'Defensive mode' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsRoute,
	path: 'defensive-mode',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( hasHostingFeature( site, HostingFeatures.DEFENSIVE_MODE ) ) {
			await queryClient.ensureQueryData( siteDefensiveModeSettingsQuery( site.ID ) );
		}
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/defensive-mode' ).then( ( d ) =>
		createLazyRoute( 'site-settings-defensive-mode' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteSettingsSftpSshRoute = createRoute( {
	staticData: {
		requiresSiteTypeSupport: 'settingsServer',
		availableToInaccessibleJetpackSites: true,
	},
	head: () => ( {
		meta: [
			{
				title: __( 'SFTP/SSH' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsRoute,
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
		createLazyRoute( 'site-settings-sftp-ssh' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteSettingsCrontabRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Cron' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsRoute,
	path: 'crontab',
	beforeLoad: ( { cause } ) => {
		if ( cause === 'preload' ) {
			return;
		}
	},
} );

export const siteSettingsCrontabIndexRoute = createRoute( {
	getParentRoute: () => siteSettingsCrontabRoute,
	path: '/',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( hasHostingFeature( site, HostingFeatures.SSH ) ) {
			queryClient.prefetchQuery( siteCrontabsQuery( site.ID ) );
		}
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/crontab' ).then( ( d ) =>
		createLazyRoute( 'site-settings-crontab' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteSettingsCrontabAddRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Add Scheduled Job' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsCrontabRoute,
	path: 'add',
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/crontab/add' ).then( ( d ) =>
		createLazyRoute( 'site-settings-crontab-add' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteSettingsCrontabEditRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Edit scheduled job' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsCrontabRoute,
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
		createLazyRoute( 'site-settings-crontab-edit' )( {
			component: () => {
				const { siteSlug, cronId } = siteSettingsCrontabEditRoute.useParams();
				return <d.default siteSlug={ siteSlug } cronId={ cronId } />;
			},
		} )
	)
);

export const siteSettingsTransferSiteRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Transfer site' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsRoute,
	path: 'transfer-site',
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		const user = queryClient.getQueryData< User >( AUTH_QUERY_KEY );
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( ! user || ! canTransferSite( site, user ) ) {
			throw redirectAsNotAllowed( { to: siteSettingsRoute.fullPath, params: { siteSlug } } );
		}
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/transfer-site' ).then( ( d ) =>
		createLazyRoute( 'site-settings-transfer-site' )( {
			component: () => (
				<d.default siteSlug={ siteRoute.useParams().siteSlug } context="dashboard_v2" />
			),
		} )
	)
);

export const siteSettingsWebApplicationFirewallRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsSecurity' },
	head: () => ( {
		meta: [
			{
				title: __( 'Web Application Firewall (WAF)' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsRoute,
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
		createLazyRoute( 'site-settings-web-application-firewall' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteSettingsWpcomLoginRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsSecurity' },
	head: () => ( {
		meta: [
			{
				title: __( 'WordPress.com login' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsRoute,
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
		createLazyRoute( 'site-settings-wpcom-login' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteSettingsRepositoriesRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsServer' },
	head: () => ( {
		meta: [
			{
				title: __( 'Repositories' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsRoute,
	path: 'repositories',
} );

export const siteSettingsRepositoriesIndexRoute = createRoute( {
	getParentRoute: () => siteSettingsRepositoriesRoute,
	path: '/',
	loader: async ( { params: { siteSlug } } ) => {
		queryClient.prefetchQuery( githubInstallationsQuery() );
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		queryClient.prefetchQuery( codeDeploymentsQuery( site.ID ) );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/repositories' ).then( ( d ) =>
		createLazyRoute( 'site-settings-repositories' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteSettingsRepositoriesConnectRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Connect repository' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsRepositoriesRoute,
	path: 'connect',
	loader: () => {
		queryClient.prefetchQuery( githubInstallationsQuery() );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/settings/repositories/connect' ).then( ( d ) =>
		createLazyRoute( 'site-settings-repositories-connect' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteSettingsRepositoriesManageRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Configure repository' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsRepositoriesRoute,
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
			createLazyRoute( 'site-settings-repositories-manage' )( {
				component: () => {
					const { siteSlug, deploymentId } = siteSettingsRepositoriesManageRoute.useParams();
					return <d.default siteSlug={ siteSlug } deploymentId={ deploymentId } />;
				},
			} )
	)
);

export const siteTrialEndedRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Your free trial has ended' ),
			},
		],
	} ),
	getParentRoute: () => siteRoute,
	path: 'trial-ended',
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( ! hasSiteTrialEnded( site ) ) {
			throw dashboardRedirect( { to: siteOverviewRoute.fullPath, params: { siteSlug } } );
		}
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/trial-ended' ).then( ( d ) =>
		createLazyRoute( 'site-trial-ended' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteCriticalErrorRoute = createRoute( {
	staticData: { availableToInaccessibleJetpackSites: true },
	head: () => ( {
		meta: [
			{
				title: __( 'Your site cannot currently be reached' ),
			},
		],
	} ),
	getParentRoute: () => siteRoute,
	path: 'critical-error',
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( ! isInJetpackCriticalErrorState( site ) ) {
			throw dashboardRedirect( { to: siteOverviewRoute.fullPath, params: { siteSlug } } );
		}
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/critical-error' ).then( ( d ) =>
		createLazyRoute( 'site-critical-error' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteDifmLiteInProgressRoute = createRoute( {
	head: ( { loaderData }: { loaderData?: { websiteContent: DifmWebsiteContentResponse } } ) => ( {
		meta: [
			{
				title: loaderData?.websiteContent?.is_website_content_submitted
					? __( 'Your content submission was successful!' )
					: __( 'Website content not submitted' ),
			},
		],
	} ),
	getParentRoute: () => siteRoute,
	path: 'site-building-in-progress',
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( ! site.options?.is_difm_lite_in_progress ) {
			throw dashboardRedirect( { to: siteOverviewRoute.fullPath, params: { siteSlug } } );
		}
	},
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		const [ websiteContent ] = await Promise.all( [
			queryClient.ensureQueryData( siteDifmWebsiteContentQuery( site.ID ) ),
			queryClient.ensureQueryData( siteDomainsQuery( site.ID ) ),
		] );
		if ( ! websiteContent.is_website_content_submitted ) {
			await queryClient.ensureQueryData( sitePurchasesQuery( site.ID ) );
		}

		return {
			websiteContent,
		};
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/site-building-in-progress' ).then( ( d ) =>
		createLazyRoute( 'site-difm-lite-in-progress' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteMigrationOverviewRoute = createRoute( {
	head: ( { loaderData }: { loaderData?: { site: Site } } ) => {
		const migrationState = loaderData && getSiteMigrationState( loaderData.site );
		let title;
		if ( loaderData && isWordPressMigration( loaderData.site ) ) {
			// One page walks a WordPress migration through all of its states, so the title can't name just one.
			title = __( 'Your migration' );
		} else if ( migrationState?.status === 'pending' ) {
			title = __( 'Your WordPress site is ready to be migrated' );
		} else if ( migrationState?.type === 'difm' ) {
			title = __( 'We’ve received your migration request' );
		} else {
			title = __( 'Your migration is underway' );
		}

		return {
			meta: [
				{
					title,
				},
			],
		};
	},
	getParentRoute: () => siteRoute,
	path: 'migration-overview',
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		let site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( ! shouldShowMigrationOverview( site ) ) {
			// A cached site can predate its migration, as when arriving from the flow that just started one.
			// So read it again before turning anyone away, unless it was read moments ago for this navigation.
			site = await queryClient
				.fetchQuery( { ...siteBySlugQuery( siteSlug ), staleTime: 1000, retry: false } )
				.catch( () => site );
		}

		if ( ! shouldShowMigrationOverview( site ) ) {
			throw dashboardRedirect( { to: siteOverviewRoute.fullPath, params: { siteSlug } } );
		}
	},
	loader: async ( { params: { siteSlug } } ) => ( {
		site: await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) ),
	} ),
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/migration-overview' ).then( ( d ) =>
		createLazyRoute( 'migration-overview' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteMigrationAssistedIntroRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Let our team migrate your site' ),
			},
		],
	} ),
	getParentRoute: () => siteRoute,
	// Under the migration's own path, so the migration lock lets it through.
	path: 'migration-overview/assisted',
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		// Only a WordPress migration the customer is still running themselves can be handed to our team.
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( ! isWordPressMigration( site ) || site.site_migration.status_v2 === 'completed' ) {
			throw dashboardRedirect( { to: siteMigrationOverviewRoute.fullPath, params: { siteSlug } } );
		}
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/migration-overview/assisted' ).then( ( d ) =>
		createLazyRoute( 'migration-overview-assisted' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteMigrationShareAccessRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Share access' ) } ] } ),
	getParentRoute: () => siteRoute,
	path: 'migration-overview/share-access',
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		const site = await queryClient
			.fetchQuery( { ...siteBySlugQuery( siteSlug ), staleTime: 0 } )
			.catch( () => undefined );
		if (
			! site ||
			! isAssistedWordPressMigration( site ) ||
			site.site_migration.status_v2 !== 'pending'
		) {
			throw dashboardRedirect( { to: siteMigrationOverviewRoute.fullPath, params: { siteSlug } } );
		}
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/migration-overview/share-access' ).then( ( d ) =>
		createLazyRoute( 'migration-overview-share-access' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const sitePlansRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Plans' ),
			},
		],
	} ),
	getParentRoute: () => siteRoute,
	path: 'plans',
	validateSearch: ( search ): SitePlansSearch => ( {
		redirect_to: typeof search.redirect_to === 'string' ? search.redirect_to : undefined,
	} ),
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}
		if ( ! isEnabled( 'dashboard/plans' ) ) {
			throw redirectAsNotAllowed( { to: siteRoute.fullPath, params: { siteSlug } } );
		}
	},
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		await queryClient.ensureQueryData( sitePlansQuery( site.ID ) );
	},
} ).lazy( () =>
	import( '../../app-dotcom/routes/sites/site/plans' ).then( ( d ) =>
		createLazyRoute( 'site-plans' )( {
			component: () => (
				<d.default
					siteSlug={ siteRoute.useParams().siteSlug }
					search={ sitePlansRoute.useSearch() }
				/>
			),
		} )
	)
);

export const createSitesRoutes = ( config: AppConfig ) => {
	if ( ! config.supports.sites ) {
		return [];
	}

	const siteRoutes: AnyRoute[] = [
		siteOverviewRoute,
		...( isOffersPrototypeEnabled() ? [ siteOffersRoute ] : [] ),
		...( isFrustrationPrototypeEnabled() ? [ siteFixRoute ] : [] ),
		siteCriticalErrorRoute,
		siteTrialEndedRoute,
		siteDifmLiteInProgressRoute,
		siteMigrationOverviewRoute,
		siteMigrationAssistedIntroRoute,
		siteMigrationShareAccessRoute,
		...( isEnabled( 'hosting/edge-rules' )
			? [
					siteEdgeRulesRoute.addChildren( [
						siteEdgeRulesIndexRoute,
						siteEdgeRulesAddRoute,
						siteEdgeRulesEditRoute,
					] ),
				]
			: [] ),
		siteDeploymentsRoute.addChildren( [ siteDeploymentsListRoute ] ),
		sitePerformanceRoute.addChildren( [
			sitePerformanceIndexRoute,
			sitePerformanceFrontendRoute,
			...( isEnabled( 'performance/apm' )
				? [
						sitePerformanceBackendRoute.addChildren( [
							sitePerformanceBackendIndexRoute,
							sitePerformanceBackendTransactionsRoute,
							sitePerformanceBackendWordPressRoute,
							sitePerformanceBackendDatabaseRoute,
							sitePerformanceBackendExternalRequestsRoute,
							sitePerformanceBackendRequestDetailRoute,
						] ),
					]
				: [] ),
		] ),
		siteMonitoringRoute,
		siteLogsRoute.addChildren( [
			siteLogsIndexRoute,
			siteLogsPhpRoute,
			siteLogsServerRoute,
			siteLogsActivityRoute,
		] ),
		siteBackupsRoute.addChildren( [
			siteBackupsIndexRoute,
			siteBackupDetailRoute.addChildren( [
				siteBackupDetailIndexRoute,
				siteBackupRestoreRoute,
				siteBackupDownloadRoute,
			] ),
		] ),
		siteScanRoute.addChildren( [
			siteScanIndexRoute,
			siteScanActiveThreatsRoute,
			siteScanHistoryRoute,
		] ),
		siteDomainsRoute,
		sitePlansRoute,
	];

	const settingsRoutes: AnyRoute[] = [
		siteSettingsIndexRoute,
		siteSettingsTransferSiteRoute,

		// General
		siteSettingsSiteVisibilityRoute,
		siteSettingsAIToolsRoute.addChildren( [
			siteSettingsAIToolsIndexRoute,
			siteSettingsAIToolsReadRoute,
			siteSettingsAIToolsWriteRoute,
			siteSettingsAIToolsSetupRoute,
		] ),
		siteSettingsSubscriptionGiftingRoute,
		siteSettingsAgencyRoute,
		siteSettingsHundredYearPlanRoute,
		siteSettingsRedirectRoute,

		// Server
		siteSettingsWordPressRoute,
		siteSettingsPHPRoute,
		siteSettingsSftpSshRoute,
		siteSettingsCrontabRoute.addChildren( [
			siteSettingsCrontabIndexRoute,
			siteSettingsCrontabAddRoute,
			siteSettingsCrontabEditRoute,
		] ),
		siteSettingsRepositoriesRoute.addChildren( [
			siteSettingsRepositoriesIndexRoute,
			siteSettingsRepositoriesConnectRoute,
			siteSettingsRepositoriesManageRoute,
		] ),
		siteSettingsDatabaseRoute,
		siteSettingsPrimaryDataCenterRoute,
		siteSettingsStaticFile404Route,
		siteSettingsCachingRoute,
		...( isEnabled( 'performance/apm' ) ? [ siteSettingsApmRoute ] : [] ),

		// Security
		siteSettingsWebApplicationFirewallRoute,
		siteSettingsWpcomLoginRoute,
		siteSettingsDefensiveModeRoute,
	];

	siteRoutes.push( siteSettingsRoute.addChildren( settingsRoutes ) );

	return [
		sitesRoute.lazy( () =>
			import( '../../app-dotcom/routes/sites' ).then( ( d ) =>
				createLazyRoute( 'sites' )( {
					component: () => <d.default search={ sitesRoute.useSearch() } />,
				} )
			)
		),
		siteRoute.addChildren( siteRoutes ),
	];
};

// Site routes which are still allowed to be accessed while a site gets the DIFM lite process.
// Defined as a `function` so that routes defined earlier can reference routes defined later.
function getDifmLiteAllowedRoutes() {
	return [ siteDifmLiteInProgressRoute.id, siteDomainsRoute.id ];
}

function isOnOverviewRoute( routeId: string | undefined ) {
	return routeId === siteOverviewRoute.id;
}

async function loadSiteLogsRoute( { params: { siteSlug } }: { params: { siteSlug: string } } ) {
	const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
	// Skip the settings prefetch for sites we know can't reach Jetpack —
	// the request would fail and the Logs page falls back to UTC defaults.
	if ( ! site.__inaccessible_jetpack_error ) {
		await queryClient.prefetchQuery( siteSettingsQuery( site.ID ) );
	}
}
