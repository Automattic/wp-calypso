import { queryClient, siteBySlugQuery, siteSettingsQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { redirectAsNotAllowed } from '../../../../../../app/router/redirect';
import { canViewHundredYearPlanSettings } from '../../../../../../sites/hundred-year-plan/utils';
import { agencySiteRoute } from '../../route';
import { agencySiteSettingsRoute } from '../route';

export const agencySiteSettingsHundredYearPlanRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsGeneral' },
	head: () => ( { meta: [ { title: __( 'Control your legacy' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
	path: 'hundred-year-plan',
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( ! canViewHundredYearPlanSettings( site ) ) {
			throw redirectAsNotAllowed( { to: agencySiteSettingsRoute.fullPath, params: { siteSlug } } );
		}
	},
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		await queryClient.ensureQueryData( siteSettingsQuery( site.ID ) );
	},
} ).lazy( () =>
	import( '../../../../../../app-dotcom/routes/sites/site/settings/hundred-year-plan' ).then(
		( d ) =>
			createLazyRoute( 'agency-site-settings-hundred-year-plan' )( {
				component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
			} )
	)
);
