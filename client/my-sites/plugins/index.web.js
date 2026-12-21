import { getLanguageRouteParam } from '@automattic/i18n-utils';
import {
	makeLayout,
	notFound,
	redirectLoggedOut,
	redirectWithoutLocaleParamIfLoggedIn,
	render as clientRender,
	redirectIfCurrentUserCannot,
	redirectToMultiSiteDashboard,
} from 'calypso/controller';
import { setupPreferences } from 'calypso/controller/preferences';
import { navigation, siteSelection, sites } from 'calypso/my-sites/controller';
import {
	browsePlugins,
	browsePluginsOrPlugin,
	renderProvisionPlugins,
	jetpackCanUpdate,
	plugins,
	scheduledUpdates,
	relatedPlugins,
	redirectTrialSites,
	redirectMailPoetUpgrade,
	scrollTopIfNoHash,
	navigationIfLoggedIn,
	maybeRedirectLoggedOut,
	redirectStagingSites,
	renderPluginsSidebar,
} from './controller';
import { maybeShowUpgradeSuccessNotice, plans, upload } from './controller-logged-in';

export default function ( router ) {
	const langParam = getLanguageRouteParam();

	router(
		`/${ langParam }/plugins/setup`,
		redirectLoggedOut,
		redirectWithoutLocaleParamIfLoggedIn,
		scrollTopIfNoHash,
		siteSelection,
		renderProvisionPlugins,
		makeLayout,
		clientRender
	);

	router(
		`/${ langParam }/plugins/setup/:site`,
		redirectLoggedOut,
		redirectWithoutLocaleParamIfLoggedIn,
		scrollTopIfNoHash,
		siteSelection,
		renderProvisionPlugins,
		redirectTrialSites,
		makeLayout,
		clientRender
	);

	router(
		`/${ langParam }/plugins/browse/:category/:site?`,
		maybeRedirectLoggedOut,
		redirectWithoutLocaleParamIfLoggedIn,
		scrollTopIfNoHash,
		siteSelection,
		navigationIfLoggedIn,
		redirectTrialSites,
		setupPreferences,
		renderPluginsSidebar,
		browsePlugins,
		makeLayout,
		clientRender
	);

	router(
		`/${ langParam }/plugins/upload`,
		redirectLoggedOut,
		redirectWithoutLocaleParamIfLoggedIn,
		scrollTopIfNoHash,
		siteSelection,
		sites,
		makeLayout,
		clientRender
	);
	router(
		`/${ langParam }/plugins/upload/:site_id`,
		redirectLoggedOut,
		redirectWithoutLocaleParamIfLoggedIn,
		scrollTopIfNoHash,
		siteSelection,
		navigation,
		redirectTrialSites,
		upload,
		makeLayout,
		maybeShowUpgradeSuccessNotice,
		clientRender
	);

	router(
		`/${ langParam }/plugins`,
		redirectWithoutLocaleParamIfLoggedIn,
		scrollTopIfNoHash,
		siteSelection,
		navigationIfLoggedIn,
		setupPreferences,
		renderPluginsSidebar,
		browsePlugins,
		makeLayout,
		clientRender
	);

	router( `/${ langParam }/plugins/plans`, notFound, makeLayout );

	router(
		`/${ langParam }/plugins/plans/:pluginSlug?/:intervalType(yearly|monthly)/:site`,
		redirectWithoutLocaleParamIfLoggedIn,
		redirectLoggedOut,
		scrollTopIfNoHash,
		siteSelection,
		navigation,
		redirectTrialSites,
		plans,
		makeLayout,
		clientRender
	);

	router(
		`/${ langParam }/plugins/manage/sites`,
		redirectToMultiSiteDashboard( '/plugins', 'plugins-manage' )
	);

	router(
		`/${ langParam }/plugins/manage/sites/:slug`,
		redirectToMultiSiteDashboard(
			( params ) => `/plugins/manage/${ params.slug }`,
			'plugins-manage'
		)
	);

	router(
		`/${ langParam }/plugins/manage/:site?`,
		redirectLoggedOut,
		redirectWithoutLocaleParamIfLoggedIn,
		scrollTopIfNoHash,
		siteSelection,
		navigation,
		redirectTrialSites,
		renderPluginsSidebar,
		plugins,
		makeLayout,
		clientRender
	);

	router(
		`/${ langParam }/plugins/:pluginFilter(active|inactive|updates)/:site_id?`,
		redirectLoggedOut,
		redirectWithoutLocaleParamIfLoggedIn,
		scrollTopIfNoHash,
		siteSelection,
		navigation,
		redirectTrialSites,
		jetpackCanUpdate,
		setupPreferences,
		renderPluginsSidebar,
		plugins,
		makeLayout,
		clientRender
	);

	router(
		[
			`/${ langParam }/plugins/scheduled-updates`,
			`/${ langParam }/plugins/scheduled-updates/:action(create)`,
			`/${ langParam }/plugins/scheduled-updates/:action(edit)/:id`,
		],
		redirectToMultiSiteDashboard( ( params ) => {
			if ( params.action === 'create' ) {
				return `/plugins/scheduled-updates/new`;
			}

			if ( params.action === 'edit' && params.id ) {
				return `/plugins/scheduled-updates/edit/${ params.id }`;
			}

			return '/plugins/scheduled-updates';
		}, 'plugins-scheduled-updates' )
	);

	router(
		[
			`/${ langParam }/plugins/scheduled-updates/:site_slug?`,
			`/${ langParam }/plugins/scheduled-updates/:action/:site_slug?`,
			`/${ langParam }/plugins/scheduled-updates/:action/:site_slug?/:schedule_id`,
		],
		redirectLoggedOut,
		siteSelection,
		redirectIfCurrentUserCannot( 'update_plugins' ),
		redirectStagingSites,
		navigation,
		scheduledUpdates,
		makeLayout,
		clientRender
	);

	// This rule needs to preceed the one below, to work
	// when the site_id parameter is omitted.
	router(
		`/${ langParam }/plugins/:plugin/related/:site_id?`,
		maybeRedirectLoggedOut,
		redirectWithoutLocaleParamIfLoggedIn,
		scrollTopIfNoHash,
		siteSelection,
		navigationIfLoggedIn,
		redirectTrialSites,
		setupPreferences,
		renderPluginsSidebar,
		relatedPlugins,
		makeLayout,
		clientRender
	);

	router(
		`/${ langParam }/plugins/mailpoet-business/upgrade/:site_id`,
		redirectLoggedOut,
		redirectWithoutLocaleParamIfLoggedIn,
		scrollTopIfNoHash,
		siteSelection,
		navigation,
		redirectTrialSites,
		redirectMailPoetUpgrade,
		makeLayout,
		clientRender
	);

	router(
		`/${ langParam }/plugins/:plugin/:site_id?`,
		maybeRedirectLoggedOut,
		redirectWithoutLocaleParamIfLoggedIn,
		scrollTopIfNoHash,
		siteSelection,
		navigationIfLoggedIn,
		redirectTrialSites,
		setupPreferences,
		renderPluginsSidebar,
		browsePluginsOrPlugin,
		makeLayout,
		clientRender
	);

	router( [ `/${ langParam }/plugins`, `/${ langParam }/plugins/*` ], redirectLoggedOut );
}
