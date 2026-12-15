import page from '@automattic/calypso-router';
import {
	redirectToDashboardSiteList,
	redirectToDashboardSiteOverview,
	redirectToDashboardSiteSettings,
} from './controller';

export default function () {
	page( '/sites/:site/settings', redirectToDashboardSiteSettings() );
	page( '/sites/:site/settings/:feature(.*)', redirectToDashboardSiteSettings() );

	page( '/sites/:site', redirectToDashboardSiteOverview );

	page( '/sites', redirectToDashboardSiteList );
	page( '/p2s', redirectToDashboardSiteList );
}
