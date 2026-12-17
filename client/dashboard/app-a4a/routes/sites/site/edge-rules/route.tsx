import { HostingFeatures } from '@automattic/api-core';
import { queryClient, siteBySlugQuery, siteEdgeRulesQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { hasHostingFeature } from '../../../../../utils/site-features';
import { agencySiteRoute } from '../route';

// `/sites/$siteSlug/edge-rules` – gated on the Edge rules hosting feature inside the page
export const agencySiteEdgeRulesRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'edgeRules' },
	head: () => ( { meta: [ { title: __( 'Edge rules' ) } ] } ),
	getParentRoute: () => agencySiteRoute,
	path: 'edge-rules',
} );

export const agencySiteEdgeRulesIndexRoute = createRoute( {
	getParentRoute: () => agencySiteEdgeRulesRoute,
	path: '/',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( hasHostingFeature( site, HostingFeatures.EDGE_RULES ) ) {
			queryClient.prefetchQuery( siteEdgeRulesQuery( site.ID ) );
		}
	},
} ).lazy( () =>
	import( '../../../../../app-dotcom/routes/sites/site/edge-rules' ).then( ( d ) =>
		createLazyRoute( 'agency-site-edge-rules-index' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);
