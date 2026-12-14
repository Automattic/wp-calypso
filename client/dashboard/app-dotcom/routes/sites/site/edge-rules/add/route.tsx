import { HostingFeatures } from '@automattic/api-core';
import { siteBySlugQuery, siteEdgeRuleCatalogQuery, queryClient } from '@automattic/api-queries';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { hasHostingFeature } from '../../../../../../utils/site-features';
import { siteRoute } from '../../route';
import { siteEdgeRulesRoute } from '../route';

export const siteEdgeRulesAddRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Add edge rule' ),
			},
		],
	} ),
	getParentRoute: () => siteEdgeRulesRoute,
	path: 'add',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( hasHostingFeature( site, HostingFeatures.EDGE_RULES ) ) {
			queryClient.prefetchQuery( siteEdgeRuleCatalogQuery( site.ID ) );
		}
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-edge-rules-add' )( {
			component: function SiteEdgeRulesAdd() {
				const { siteSlug } = siteRoute.useParams();
				return <d.default siteSlug={ siteSlug } />;
			},
		} )
	)
);
