import { userSettingsQuery, siteBySlugQuery, queryClient } from '@automattic/api-queries';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { siteRoute } from '../../../../route';
import { redirectSiteAIAgentsSubpageToHub } from '../../route';
import { siteAIAgentsConnectRoute } from '../route';

export const siteAIAgentsConnectSetupRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Connect AI agent' ),
			},
		],
	} ),
	getParentRoute: () => siteAIAgentsConnectRoute,
	path: 'setup',
	beforeLoad: redirectSiteAIAgentsSubpageToHub,
	loader: async ( { params: { siteSlug } } ) => {
		await Promise.all( [
			queryClient.ensureQueryData( userSettingsQuery() ),
			queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) ),
		] );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-ai-agents-connect-setup' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);
