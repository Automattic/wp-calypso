import { siteBySlugQuery, queryClient } from '@automattic/api-queries';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { redirectAsNotAllowed } from '../../../../../../app/router/redirect';
import { canViewApm, hasBackendAccess } from '../../../../../../sites/apm/utils/backend-access';
import { siteRoute } from '../../route';
import { sitePerformanceFrontendRoute } from '../frontend/route';
import { sitePerformanceRoute } from '../route';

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

export async function prefetchApmAggregate( siteSlug: string ) {
	const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
	// The page shows an upsell instead of APM data on these plans.
	if ( ! hasBackendAccess( site.plan?.product_slug ) ) {
		return;
	}
	const [ { siteApmAggregateRollingQuery }, { getStoredOrDefaultTimeframe, TIMEFRAME_SECONDS } ] =
		await Promise.all( [
			import( '@automattic/api-queries' ),
			import( '../../../../../../sites/apm/utils/timeframe' ),
		] );
	const windowSec = TIMEFRAME_SECONDS[ getStoredOrDefaultTimeframe() ];
	await queryClient.ensureQueryData( siteApmAggregateRollingQuery( site.ID, windowSec ) );
}

export const sitePerformanceBackendIndexRoute = createRoute( {
	getParentRoute: () => sitePerformanceBackendRoute,
	path: '/',
	loader: ( { params: { siteSlug } } ) => prefetchApmAggregate( siteSlug ),
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-performance-backend-index' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } tab="overview" />,
		} )
	)
);
