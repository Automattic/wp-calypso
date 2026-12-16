import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { siteRoute } from '../../../route';
import { siteAIAgentsRoute } from '../route';

export const siteAIAgentsWordPressAgentRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'WordPress Agent' ),
			},
		],
	} ),
	getParentRoute: () => siteAIAgentsRoute,
	path: 'wordpress-agent',
} );

export const siteAIAgentsWordPressAgentIndexRoute = createRoute( {
	getParentRoute: () => siteAIAgentsWordPressAgentRoute,
	path: '/',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-ai-agents-wordpress-agent-index' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);
