import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agencySiteRoute } from '../../../route';
import { agencySiteSettingsCrontabRoute } from '../route';

export const agencySiteSettingsCrontabAddRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Add Scheduled Job' ) } ] } ),
	getParentRoute: () => agencySiteSettingsCrontabRoute,
	path: 'add',
} ).lazy( () =>
	import( '../../../../../../../app-dotcom/routes/sites/site/settings/crontab/add' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-crontab-add' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);
