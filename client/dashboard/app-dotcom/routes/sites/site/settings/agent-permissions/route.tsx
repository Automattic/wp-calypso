import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import {
	guardSiteAIAgentsRoute,
	loadSiteAIAgentsRoute,
} from '../../../../../../sites/ai-agents/route-guards';
import { siteRoute } from '../../route';
import { siteSettingsRoute } from '../route';

export const siteAIAgentsPermissionsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Permissions' ),
			},
		],
	} ),
	staticData: { requiresSiteTypeSupport: 'settingsGeneralAITools' },
	getParentRoute: () => siteSettingsRoute,
	path: 'agent-permissions',
	beforeLoad: ( context ) => guardSiteAIAgentsRoute( context, { needsConnectedAgents: true } ),
	loader: loadSiteAIAgentsRoute,
} );

export const siteAIAgentsPermissionsIndexRoute = createRoute( {
	getParentRoute: () => siteAIAgentsPermissionsRoute,
	path: '/',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-settings-agent-permissions-index' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);
