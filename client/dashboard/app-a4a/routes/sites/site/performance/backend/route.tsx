import {
	queryClient,
	siteApmAggregateRollingQuery,
	siteBySlugQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { redirectAsNotAllowed } from '../../../../../../app/router/redirect';
import { canViewApm, hasBackendAccess } from '../../../../../../sites/apm/utils/backend-access';
import { agencySiteRoute } from '../../route';
import { agencySitePerformanceFrontendRoute } from '../frontend/route';
import { agencySitePerformanceRoute } from '../route';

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

export async function prefetchAgencyApmAggregate( siteSlug: string ) {
	const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
	// The page shows an upsell instead of APM data on these plans.
	if ( ! hasBackendAccess( site.plan?.product_slug ) ) {
		return;
	}
	const { getStoredOrDefaultTimeframe, TIMEFRAME_SECONDS } =
		await import( '../../../../../../sites/apm/utils/timeframe' );
	const windowSec = TIMEFRAME_SECONDS[ getStoredOrDefaultTimeframe() ];
	await queryClient.ensureQueryData( siteApmAggregateRollingQuery( site.ID, windowSec ) );
}

export const agencySitePerformanceBackendIndexRoute = createRoute( {
	getParentRoute: () => agencySitePerformanceBackendRoute,
	path: '/',
	loader: ( { params: { siteSlug } } ) => prefetchAgencyApmAggregate( siteSlug ),
} ).lazy( () =>
	import( '../../../../../../app-dotcom/routes/sites/site/performance/backend' ).then( ( d ) =>
		createLazyRoute( 'agency-site-performance-backend-index' )( {
			component: () => (
				<d.default siteSlug={ agencySiteRoute.useParams().siteSlug } tab="overview" />
			),
		} )
	)
);
