import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { siteRoute } from '../../../route';
import { siteAIAgentsRoute, redirectSiteAIAgentsSubpageToHub } from '../route';

export const siteAIAgentsPermissionsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Permissions' ),
			},
		],
	} ),
	getParentRoute: () => siteAIAgentsRoute,
	path: 'permissions',
	beforeLoad: redirectSiteAIAgentsSubpageToHub,
} );

export const siteAIAgentsPermissionsIndexRoute = createRoute( {
	getParentRoute: () => siteAIAgentsPermissionsRoute,
	path: '/',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-ai-agents-permissions-index' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);
