import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { redirectAsNotAllowed } from '../../../../../../app/router/redirect';
import { canViewApm } from '../../../../../../sites/apm/utils/backend-access';
import { agencySiteRoute } from '../../route';
import { agencySiteSettingsRoute } from '../route';

export const agencySiteSettingsApmRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsServer' },
	head: () => ( { meta: [ { title: __( 'Application Performance Monitoring' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
	path: 'apm',
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}
		if ( ! ( await canViewApm() ) ) {
			throw redirectAsNotAllowed( {
				to: agencySiteSettingsRoute.fullPath,
				params: { siteSlug },
			} );
		}
	},
} ).lazy( () =>
	import( '../../../../../../app-dotcom/routes/sites/site/settings/apm' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-apm' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);
