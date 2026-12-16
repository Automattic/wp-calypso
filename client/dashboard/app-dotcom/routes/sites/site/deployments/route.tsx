import { codeDeploymentsQuery, siteBySlugQuery, queryClient } from '@automattic/api-queries';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { validateDeploymentsSearch } from '../../../../../sites/deployments/utils/deployments-search';
import { siteRoute } from '../route';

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
	import( './layout' ).then( ( d ) =>
		createLazyRoute( 'site-deployments' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteDeploymentsIndexRoute = createRoute( {
	getParentRoute: () => siteDeploymentsRoute,
	path: '/',
	validateSearch: validateDeploymentsSearch,
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		queryClient.prefetchQuery( codeDeploymentsQuery( site.ID ) );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-deployments-index' )( {
			component: () => (
				<d.default
					siteSlug={ siteRoute.useParams().siteSlug }
					search={ siteDeploymentsIndexRoute.useSearch() }
				/>
			),
		} )
	)
);
