import { codeDeploymentQuery, siteBySlugQuery, queryClient } from '@automattic/api-queries';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { siteSettingsRepositoriesRoute } from '../../route';

export const siteSettingsRepositoriesManageRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Configure repository' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsRepositoriesRoute,
	path: 'manage/$deploymentId',
	parseParams: ( params ) => ( {
		deploymentId: Number( params.deploymentId ),
	} ),
	loader: async ( { params: { siteSlug, deploymentId } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		await queryClient.ensureQueryData( codeDeploymentQuery( site.ID, deploymentId ) );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-settings-repositories-manage' )( {
			component: () => {
				const { siteSlug, deploymentId } = siteSettingsRepositoriesManageRoute.useParams();
				return <d.default siteSlug={ siteSlug } deploymentId={ deploymentId } />;
			},
		} )
	)
);
