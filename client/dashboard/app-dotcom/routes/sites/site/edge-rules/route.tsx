import { HostingFeatures } from '@automattic/api-core';
import { siteBySlugQuery, siteEdgeRulesQuery, queryClient } from '@automattic/api-queries';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { hasHostingFeature } from '../../../../../utils/site-features';
import { siteRoute } from '../route';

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
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-edge-rules-index' )( {
			component: function SiteEdgeRules() {
				const { siteSlug } = siteRoute.useParams();
				return <d.default siteSlug={ siteSlug } />;
			},
		} )
	)
);
