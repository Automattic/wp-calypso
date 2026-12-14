import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { siteRoute } from '../../../route';
import { siteSettingsCrontabRoute } from '../route';

export const siteSettingsCrontabAddRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Add Scheduled Job' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsCrontabRoute,
	path: 'add',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-settings-crontab-add' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);
