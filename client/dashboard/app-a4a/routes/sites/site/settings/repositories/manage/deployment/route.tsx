import { codeDeploymentQuery, queryClient, siteBySlugQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agencySiteSettingsRepositoriesRoute } from '../../route';

export const agencySiteSettingsRepositoriesManageRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Configure repository' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRepositoriesRoute,
	path: 'manage/$deploymentId',
	parseParams: ( params ) => ( {
		deploymentId: Number( params.deploymentId ),
	} ),
	loader: async ( { params: { siteSlug, deploymentId } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		await queryClient.ensureQueryData( codeDeploymentQuery( site.ID, deploymentId ) );
	},
} ).lazy( () =>
	import( '../../../../../../../../app-dotcom/routes/sites/site/settings/repositories/manage/deployment' ).then(
		( d ) =>
			createLazyRoute( 'agency-site-settings-repositories-manage' )( {
				component: () => {
					const { siteSlug, deploymentId } = agencySiteSettingsRepositoriesManageRoute.useParams();
					return <d.default siteSlug={ siteSlug } deploymentId={ deploymentId } />;
				},
			} )
	)
);
