import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import {
	guardSiteAIAgentsRoute,
	loadSiteAIAgentsRoute,
} from '../../../../../../sites/ai-agents/route-guards';
import { siteRoute } from '../../route';
import { siteSettingsRoute } from '../route';

export const siteAIAgentsWordPressAgentRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'WordPress Agent' ),
			},
		],
	} ),
	staticData: { requiresSiteTypeSupport: 'settingsGeneralAITools' },
	getParentRoute: () => siteSettingsRoute,
	path: 'wordpress-agent',
	beforeLoad: ( context ) => guardSiteAIAgentsRoute( context ),
	loader: loadSiteAIAgentsRoute,
} );

export const siteAIAgentsWordPressAgentIndexRoute = createRoute( {
	getParentRoute: () => siteAIAgentsWordPressAgentRoute,
	path: '/',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-settings-wordpress-agent-index' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);
