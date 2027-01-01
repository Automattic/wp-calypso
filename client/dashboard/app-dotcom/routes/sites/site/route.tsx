import { HostingFeatures } from '@automattic/api-core';
import {
	rawUserPreferencesQuery,
	siteLastFiveActivityLogEntriesQuery,
	siteLastBackupQuery,
	siteMediaStorageQuery,
	siteCurrentPlanQuery,
	siteBySlugQuery,
	siteLatestAtomicTransferQuery,
	siteByIdQuery,
	siteAdminBarQuery,
	siteAdminMenuQuery,
	sitePreviewLinksQuery,
	sitePurchasesQuery,
	siteScanQuery,
	staticSiteImportSessionQuery,
	wowFunnelPendingQuery,
	queryClient,
} from '@automattic/api-queries';
import { isSupportSession } from '@automattic/calypso-support-session';
import { createLazyRoute, createRoute, lazyRouteComponent, notFound } from '@tanstack/react-router';
import { AUTH_QUERY_KEY } from '../../../../app/auth';
import { dashboardRedirect, redirectAsNotAllowed } from '../../../../app/router/redirect';
import { rootRoute } from '../../../../app/router/root';
import { ensureFreePlanTrialOfferData } from '../../../../sites/free-plan-trial/utils/ensure-free-plan-trial-offer-data';
import { isInJetpackCriticalErrorState } from '../../../../sites/jetpack-critical-error/utils';
import { ensureSiteDownNoticeData } from '../../../../sites/monitoring/utils';
import { ensureSiteCopyCompletedNoticeData } from '../../../../sites/site-copy/utils';
import { ensureSiteExpiryNoticeData } from '../../../../sites/site-expiry-notice/utils/ensure-site-expiry-notice-data';
import { ensureSiteOverviewUpsells } from '../../../../sites/site-overview-upsells/utils/site-overview-upsell-query';
import {
	isAwaitingAtomicTransfer,
	mayBeAwaitingAtomicTransfer,
} from '../../../../sites/utils/atomic-transfers';
import { getSiteTypeFeatureSupports } from '../../../../sites/utils/type-feature-support';
import { getActivityLogHiddenGroups, hasHostingFeature } from '../../../../utils/site-features';
import { getSiteDisplayName } from '../../../../utils/site-name';
import {
	canManageSite,
	isSiteMember,
	SitePermissionError,
} from '../../../../utils/site-permissions';
import { hasSiteTrialEnded } from '../../../../utils/site-plan';
import { shouldShowMigrationOverview } from '../../../../utils/site-status';
import {
	couldBeUnpaidFunnelSite,
	isSelfHostedJetpackConnected,
} from '../../../../utils/site-types';
import { siteDomainsRoute } from './domains/route';
import { siteBuildingInProgressRoute } from './site-building-in-progress/route';
import type { SiteOverviewPreviewSearch } from '.';
import type { DifmOfferSearch } from '../../../../sites/difm/components/difm-offer-card/thank-you';
import type { MigrationCompletedSearch } from '../../../../sites/migration/components/migration-completed-notice';
import type { StaticSiteImportSearch } from '../../../../sites/static-site-import/types';
import type { Site, User } from '@automattic/api-core';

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

const SiteError = lazyRouteComponent( () => import( './error' ) );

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

		let site: Site;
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
			// A cached site can outlive its migration, as when arriving from the flow that just finished one. So read it
			// again before sending anyone to the migration page. A site fetched just now for this navigation is reused.
			site = await queryClient
				.fetchQuery( { ...siteBySlugQuery( siteSlug ), staleTime: 1000, retry: false } )
				.catch( () => site );
			if ( shouldShowMigrationOverview( site ) ) {
				throw dashboardRedirect( { to: migrationUrl } );
			}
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
	import( './layout' ).then( ( d ) =>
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
	): StaticSiteImportSearch &
		DifmOfferSearch &
		MigrationCompletedSearch &
		SiteOverviewPreviewSearch => {
		const asString = ( value: unknown ) => ( typeof value === 'string' ? value : undefined );
		return {
			importSessionId: asString( search.importSessionId ),
			from: asString( search.from ),
			// The router reads `launch=true` as a boolean; a hand-typed string still counts.
			launch: search.launch === true || search.launch === 'true' ? true : undefined,
			difmOffer:
				search.difmOffer === 'purchased' || search.difmOffer === 'open'
					? search.difmOffer
					: undefined,
			source: asString( search.source ),
			migration: search.migration === 'completed' ? 'completed' : undefined,
			preview:
				search.preview === 'paused' || search.preview === 'active' ? search.preview : undefined,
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

			// Settles the trial offer's experiment so the offer never pops in.
			ensureFreePlanTrialOfferData( site ),

			// The experiments decide what the page shows, so settle them before the first paint.
			// A preload (hovering a link) would count the user as exposed without a visit.
			! preload && ensureSiteOverviewUpsells( site ),

			// Ensure storage specifically is loaded because the warning notice can cause a layout shift
			queryClient.ensureQueryData( siteMediaStorageQuery( site.ID ) ).catch( () => {
				// Error gets logged at ErrorBoundary.
			} ),

			ensureSiteCopyCompletedNoticeData( site ),

			ensureSiteDownNoticeData( site ),

			// An unpaid preview gets its own Overview.
			couldBeUnpaidFunnelSite( site ) &&
				queryClient
					.fetchQuery( { ...wowFunnelPendingQuery(), staleTime: 0, retry: false } )
					.catch( () => {
						// Without the lookup, the regular Overview shows. Not retried, so it can't hold up the page.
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
	import( '.' ).then( ( d ) =>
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

// Site routes which are still allowed to be accessed while a site gets the DIFM lite process.
// Defined as a `function` so that routes defined earlier can reference routes defined later.
function getDifmLiteAllowedRoutes() {
	return [ siteBuildingInProgressRoute.id, siteDomainsRoute.id ];
}

function isOnOverviewRoute( routeId: string | undefined ) {
	return routeId === siteOverviewRoute.id;
}
