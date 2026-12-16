import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { validatePerformanceFrontendSearch } from '../../../../../../sites/performance/utils';
import { agencySiteRoute } from '../../route';
import { agencySitePerformanceRoute } from '../route';

export const agencySitePerformanceFrontendRoute = createRoute( {
	getParentRoute: () => agencySitePerformanceRoute,
	path: 'frontend',
	validateSearch: validatePerformanceFrontendSearch,
} ).lazy( () =>
	import( '../../../../../../app-dotcom/routes/sites/site/performance/frontend' ).then( ( d ) =>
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
