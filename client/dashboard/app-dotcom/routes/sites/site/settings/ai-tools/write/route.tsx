import { userSettingsQuery, siteBySlugQuery, queryClient } from '@automattic/api-queries';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { siteRoute } from '../../../route';
import { siteSettingsAIToolsRoute, redirectSiteAiToolsSubpageToHub } from '../route';

export const siteSettingsAIToolsWriteRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Write' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsAIToolsRoute,
	path: 'write',
	beforeLoad: redirectSiteAiToolsSubpageToHub,
	loader: async ( { params: { siteSlug } } ) => {
		await Promise.all( [
			queryClient.ensureQueryData( userSettingsQuery() ),
			queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) ),
		] );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-settings-ai-tools-write' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);
