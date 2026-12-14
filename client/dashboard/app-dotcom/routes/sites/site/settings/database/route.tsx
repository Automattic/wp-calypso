import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { siteRoute } from '../../route';
import { siteSettingsRoute } from '../route';

export const siteSettingsDatabaseRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsServer' },
	head: () => ( {
		meta: [
			{
				title: __( 'Database' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsRoute,
	path: 'database',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-settings-database' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);
