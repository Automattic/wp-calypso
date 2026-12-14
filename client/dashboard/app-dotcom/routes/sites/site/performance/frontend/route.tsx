import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { validatePerformanceFrontendSearch } from '../../../../../../sites/performance/utils';
import { siteRoute } from '../../route';
import { sitePerformanceRoute } from '../route';

export const sitePerformanceFrontendRoute = createRoute( {
	getParentRoute: () => sitePerformanceRoute,
	path: 'frontend',
	validateSearch: validatePerformanceFrontendSearch,
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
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
