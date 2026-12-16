import { queryClient, siteBySlugQuery, siteCrontabsQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agencySiteSettingsCrontabRoute } from '../../route';

export const agencySiteSettingsCrontabEditRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Edit scheduled job' ) } ] } ),
	getParentRoute: () => agencySiteSettingsCrontabRoute,
	path: '$cronId/edit',
	parseParams: ( params ) => ( {
		cronId: Number( params.cronId ),
	} ),
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		await queryClient.ensureQueryData( siteCrontabsQuery( site.ID ) );
	},
} ).lazy( () =>
	import( '../../../../../../../../app-dotcom/routes/sites/site/settings/crontab/cron/edit' ).then(
		( d ) =>
			createLazyRoute( 'agency-site-settings-crontab-edit' )( {
				component: () => {
					const { siteSlug, cronId } = agencySiteSettingsCrontabEditRoute.useParams();
					return <d.default siteSlug={ siteSlug } cronId={ cronId } />;
				},
			} )
	)
);
