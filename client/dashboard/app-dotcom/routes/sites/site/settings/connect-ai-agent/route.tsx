import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import {
	guardSiteAIAgentsRoute,
	loadSiteAIAgentsRoute,
} from '../../../../../../sites/ai-agents/route-guards';
import { siteRoute } from '../../route';
import { siteSettingsRoute } from '../route';

export const siteAIAgentsConnectRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Connect an AI agent' ),
			},
		],
	} ),
	staticData: { requiresSiteTypeSupport: 'settingsGeneralAITools' },
	getParentRoute: () => siteSettingsRoute,
	path: 'connect-ai-agent',
	beforeLoad: ( context ) => guardSiteAIAgentsRoute( context, { needsConnectedAgents: true } ),
	loader: loadSiteAIAgentsRoute,
} );

export const siteAIAgentsConnectIndexRoute = createRoute( {
	getParentRoute: () => siteAIAgentsConnectRoute,
	path: '/',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-settings-connect-ai-agent-index' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);
