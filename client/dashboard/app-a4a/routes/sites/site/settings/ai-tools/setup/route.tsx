import { queryClient, siteBySlugQuery, userSettingsQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agencySiteRoute } from '../../../route';
import { agencySiteSettingsAIToolsRoute, redirectAgencySiteAiToolsSubpageToHub } from '../route';

export const agencySiteSettingsAIToolsSetupRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Manual setup' ) } ] } ),
	getParentRoute: () => agencySiteSettingsAIToolsRoute,
	path: 'setup',
	beforeLoad: redirectAgencySiteAiToolsSubpageToHub,
	loader: async ( { params: { siteSlug } } ) => {
		await Promise.all( [
			queryClient.ensureQueryData( userSettingsQuery() ),
			queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) ),
		] );
	},
} ).lazy( () =>
	import( '../../../../../../../app-dotcom/routes/sites/site/settings/connect-ai-agent/setup' ).then(
		( d ) =>
			createLazyRoute( 'agency-site-settings-ai-tools-setup' )( {
				component: function AgencySiteSettingsAIToolsSetup() {
					const { siteSlug } = agencySiteRoute.useParams();
					return (
						<d.default
							siteSlug={ siteSlug }
							permissionsPath={ `/sites/${ siteSlug }/settings/ai-tools` }
						/>
					);
				},
			} )
	)
);
