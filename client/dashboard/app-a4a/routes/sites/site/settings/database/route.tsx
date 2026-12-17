import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agencySiteRoute } from '../../route';
import { agencySiteSettingsRoute } from '../route';

export const agencySiteSettingsDatabaseRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsServer' },
	head: () => ( { meta: [ { title: __( 'Database' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
	path: 'database',
} ).lazy( () =>
	import( '../../../../../../app-dotcom/routes/sites/site/settings/database' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-database' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);
