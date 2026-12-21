import { HostingFeatures } from '@automattic/api-core';
import {
	siteBySlugQuery,
	siteEdgeRuleCatalogQuery,
	siteEdgeRulesQuery,
	queryClient,
} from '@automattic/api-queries';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { hasHostingFeature } from '../../../../../../../utils/site-features';
import { siteEdgeRulesRoute } from '../../route';

export const siteEdgeRulesEditRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Edit edge rule' ),
			},
		],
	} ),
	getParentRoute: () => siteEdgeRulesRoute,
	path: '$ruleId/edit',
	parseParams: ( params ) => ( {
		ruleId: Number( params.ruleId ),
	} ),
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( hasHostingFeature( site, HostingFeatures.EDGE_RULES ) ) {
			queryClient.prefetchQuery( siteEdgeRuleCatalogQuery( site.ID ) );
			queryClient.prefetchQuery( siteEdgeRulesQuery( site.ID ) );
		}
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-edge-rules-edit' )( {
			component: function SiteEdgeRulesEdit() {
				const { siteSlug, ruleId } = siteEdgeRulesEditRoute.useParams();
				return <d.default siteSlug={ siteSlug } ruleId={ ruleId } />;
			},
		} )
	)
);
