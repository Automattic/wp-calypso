import { queryClient, siteBySlugQuery, userSettingsQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agencySiteRoute } from '../../../route';
import { agencySiteSettingsAIToolsRoute, redirectAgencySiteAiToolsSubpageToHub } from '../route';

export const agencySiteSettingsAIToolsWriteRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Write' ) } ] } ),
	getParentRoute: () => agencySiteSettingsAIToolsRoute,
	path: 'write',
	beforeLoad: redirectAgencySiteAiToolsSubpageToHub,
	loader: async ( { params: { siteSlug } } ) => {
		await Promise.all( [
			queryClient.ensureQueryData( userSettingsQuery() ),
			queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) ),
		] );
	},
} ).lazy( () =>
	import( '../../../../../../../app-dotcom/routes/sites/site/settings/agent-permissions/write' ).then(
		( d ) =>
			createLazyRoute( 'agency-site-settings-ai-tools-write' )( {
				component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
			} )
	)
);
