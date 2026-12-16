import { userSettingsQuery, siteBySlugQuery, queryClient } from '@automattic/api-queries';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { siteRoute } from '../../../../route';
import { redirectSiteAIAgentsSubpageToHub } from '../../route';
import { siteAIAgentsPermissionsRoute } from '../route';

export const siteAIAgentsPermissionsWriteRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Write' ),
			},
		],
	} ),
	getParentRoute: () => siteAIAgentsPermissionsRoute,
	path: 'write',
	beforeLoad: redirectSiteAIAgentsSubpageToHub,
	loader: async ( { params: { siteSlug } } ) => {
		await Promise.all( [
			queryClient.ensureQueryData( userSettingsQuery() ),
			queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) ),
		] );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-ai-agents-permissions-write' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);
