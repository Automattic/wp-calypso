import { HostingFeatures } from '@automattic/api-core';
import { queryClient, siteBySlugQuery, siteEdgeRuleCatalogQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { hasHostingFeature } from '../../../../../../utils/site-features';
import { agencySiteRoute } from '../../route';
import { agencySiteEdgeRulesRoute } from '../route';

export const agencySiteEdgeRulesAddRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Add edge rule' ) } ] } ),
	getParentRoute: () => agencySiteEdgeRulesRoute,
	path: 'add',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( hasHostingFeature( site, HostingFeatures.EDGE_RULES ) ) {
			queryClient.prefetchQuery( siteEdgeRuleCatalogQuery( site.ID ) );
		}
	},
} ).lazy( () =>
	import( '../../../../../../app-dotcom/routes/sites/site/edge-rules/add' ).then( ( d ) =>
		createLazyRoute( 'agency-site-edge-rules-add' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);
