import page from '@automattic/calypso-router';
import {
	makeLayout,
	render as clientRender,
	maybeRedirectToMultiSiteDashboard,
} from 'calypso/controller';
import { setupPreferences } from 'calypso/controller/preferences';
import { siteSelection, navigation } from 'calypso/my-sites/controller';
import { SETTINGS_SITE } from './components/site-preview-pane/constants';
import {
	redirectToDashboardSiteList,
	redirectToDashboardSiteOverview,
	siteDashboard,
} from './controller';
import { dashboardBackportSiteSettings } from './settings/controller';

export default function () {
	/**
	 * Backport Multi-site Dashboard
	 */
	page( '/sites/settings/site/:site', ( context ) => {
		return page.redirect( `/sites/${ context.params.site }/settings` );
	} );

	// `/:feature?` is a single segment; nested paths like `ai-tools/read` must be registered explicitly
	// or page.js will not match after TanStack sync calls `page.show()` → embed unmounts (blank screen).
	const dashboardBackportSiteSettingsStack = [
		siteSelection,
		setupPreferences,
		maybeRedirectToMultiSiteDashboard(),
		navigation,
		dashboardBackportSiteSettings,
		siteDashboard( SETTINGS_SITE ),
		makeLayout,
		clientRender,
	];
	page( '/sites/:site/settings/ai-tools/read', ...dashboardBackportSiteSettingsStack );
	page( '/sites/:site/settings/ai-tools/write', ...dashboardBackportSiteSettingsStack );
	page( '/sites/:site/settings/ai-tools/setup', ...dashboardBackportSiteSettingsStack );

	page(
		'/sites/:site/settings/:feature?',
		siteSelection,
		setupPreferences,
		maybeRedirectToMultiSiteDashboard(),
		navigation,
		dashboardBackportSiteSettings,
		siteDashboard( SETTINGS_SITE ),
		makeLayout,
		clientRender
	);

	page( '/sites/:site', redirectToDashboardSiteOverview );

	page( '/sites', redirectToDashboardSiteList );
	page( '/p2s', redirectToDashboardSiteList );
}
