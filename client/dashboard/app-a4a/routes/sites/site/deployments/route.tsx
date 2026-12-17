import { codeDeploymentsQuery, queryClient, siteBySlugQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { validateDeploymentsSearch } from '../../../../../sites/deployments/utils/deployments-search';
import { agencySiteRoute } from '../route';

// `/sites/$siteSlug/deployments` – layout gating on the Deployments hosting feature
export const agencySiteDeploymentsRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'deployments' },
	head: () => ( { meta: [ { title: __( 'Deployments' ) } ] } ),
	getParentRoute: () => agencySiteRoute,
	path: 'deployments',
} ).lazy( () =>
	import( '../../../../../app-dotcom/routes/sites/site/deployments/layout' ).then( ( d ) =>
		createLazyRoute( 'agency-site-deployments' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);

export const agencySiteDeploymentsIndexRoute = createRoute( {
	getParentRoute: () => agencySiteDeploymentsRoute,
	path: '/',
	validateSearch: validateDeploymentsSearch,
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		queryClient.prefetchQuery( codeDeploymentsQuery( site.ID ) );
	},
} ).lazy( () =>
	import( '../../../../../app-dotcom/routes/sites/site/deployments' ).then( ( d ) =>
		createLazyRoute( 'agency-site-deployments-index' )( {
			component: () => (
				<d.default
					siteSlug={ agencySiteRoute.useParams().siteSlug }
					search={ agencySiteDeploymentsIndexRoute.useSearch() }
				/>
			),
		} )
	)
);
