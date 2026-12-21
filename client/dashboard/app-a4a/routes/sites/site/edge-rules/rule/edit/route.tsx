import { HostingFeatures } from '@automattic/api-core';
import {
	queryClient,
	siteBySlugQuery,
	siteEdgeRuleCatalogQuery,
	siteEdgeRulesQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { hasHostingFeature } from '../../../../../../../utils/site-features';
import { agencySiteEdgeRulesRoute } from '../../route';

export const agencySiteEdgeRulesEditRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Edit edge rule' ) } ] } ),
	getParentRoute: () => agencySiteEdgeRulesRoute,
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
	import( '../../../../../../../app-dotcom/routes/sites/site/edge-rules/rule/edit' ).then( ( d ) =>
		createLazyRoute( 'agency-site-edge-rules-edit' )( {
			component: () => {
				const { siteSlug, ruleId } = agencySiteEdgeRulesEditRoute.useParams();
				return <d.default siteSlug={ siteSlug } ruleId={ ruleId } />;
			},
		} )
	)
);
