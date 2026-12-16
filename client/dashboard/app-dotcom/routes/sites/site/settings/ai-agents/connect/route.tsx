import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { siteRoute } from '../../../route';
import { siteAIAgentsRoute, redirectSiteAIAgentsSubpageToHub } from '../route';

export const siteAIAgentsConnectRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Connect an AI agent' ),
			},
		],
	} ),
	getParentRoute: () => siteAIAgentsRoute,
	path: 'connect',
	beforeLoad: redirectSiteAIAgentsSubpageToHub,
} );

export const siteAIAgentsConnectIndexRoute = createRoute( {
	getParentRoute: () => siteAIAgentsConnectRoute,
	path: '/',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-ai-agents-connect-index' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);
