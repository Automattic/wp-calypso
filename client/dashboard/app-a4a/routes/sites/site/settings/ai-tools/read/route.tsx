import { queryClient, siteBySlugQuery, userSettingsQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agencySiteRoute } from '../../../route';
import { agencySiteSettingsAIToolsRoute, redirectAgencySiteAiToolsSubpageToHub } from '../route';

export const agencySiteSettingsAIToolsReadRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Read' ) } ] } ),
	getParentRoute: () => agencySiteSettingsAIToolsRoute,
	path: 'read',
	beforeLoad: redirectAgencySiteAiToolsSubpageToHub,
	loader: async ( { params: { siteSlug } } ) => {
		await Promise.all( [
			queryClient.ensureQueryData( userSettingsQuery() ),
			queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) ),
		] );
	},
} ).lazy( () =>
	import( '../../../../../../../app-dotcom/routes/sites/site/settings/agent-permissions/read' ).then(
		( d ) =>
			createLazyRoute( 'agency-site-settings-ai-tools-read' )( {
				component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
			} )
	)
);
