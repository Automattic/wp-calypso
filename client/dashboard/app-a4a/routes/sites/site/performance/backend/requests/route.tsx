import { queryClient, siteApmDetailQuery, siteBySlugQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agencySiteRoute } from '../../../route';
import { agencySitePerformanceBackendRoute } from '../route';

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
			await import( '../../../../../../../sites/apm/utils/timeframe' );
		const windowSec = TIMEFRAME_SECONDS[ getStoredOrDefaultTimeframe() ];
		await queryClient.ensureQueryData(
			siteApmDetailQuery( site.ID, { method, route, windowSec } )
		);
	},
} ).lazy( () =>
	import( '../../../../../../../app-dotcom/routes/sites/site/performance/backend/requests' ).then(
		( d ) =>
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
