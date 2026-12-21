import { siteBySlugQuery, siteCrontabsQuery, queryClient } from '@automattic/api-queries';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { siteSettingsCrontabRoute } from '../../route';

export const siteSettingsCrontabEditRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Edit scheduled job' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsCrontabRoute,
	path: '$cronId/edit',
	parseParams: ( params ) => ( {
		cronId: Number( params.cronId ),
	} ),
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		await queryClient.ensureQueryData( siteCrontabsQuery( site.ID ) );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-settings-crontab-edit' )( {
			component: () => {
				const { siteSlug, cronId } = siteSettingsCrontabEditRoute.useParams();
				return <d.default siteSlug={ siteSlug } cronId={ cronId } />;
			},
		} )
	)
);
