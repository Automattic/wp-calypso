import calypsoConfig from '@automattic/calypso-config';
import { Router, createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { APP_CONTEXT_DEFAULT_CONFIG } from 'calypso/dashboard/app/context';
import { handleOnCatch, initLogger } from 'calypso/dashboard/app/logger';
import { siteSettingsAgencyRoute } from 'calypso/dashboard/app-dotcom/routes/sites/site/settings/agency/route';
import { siteSettingsAIToolsRoute } from 'calypso/dashboard/app-dotcom/routes/sites/site/settings/ai-tools/route';
import { siteSettingsCachingRoute } from 'calypso/dashboard/app-dotcom/routes/sites/site/settings/caching/route';
import { siteSettingsDatabaseRoute } from 'calypso/dashboard/app-dotcom/routes/sites/site/settings/database/route';
import { siteSettingsDefensiveModeRoute } from 'calypso/dashboard/app-dotcom/routes/sites/site/settings/defensive-mode/route';
import { siteSettingsHundredYearPlanRoute } from 'calypso/dashboard/app-dotcom/routes/sites/site/settings/hundred-year-plan/route';
import { siteSettingsPHPRoute } from 'calypso/dashboard/app-dotcom/routes/sites/site/settings/php/route';
import { siteSettingsPrimaryDataCenterRoute } from 'calypso/dashboard/app-dotcom/routes/sites/site/settings/primary-data-center/route';
import { siteSettingsRoute } from 'calypso/dashboard/app-dotcom/routes/sites/site/settings/route';
import { siteSettingsSftpSshRoute } from 'calypso/dashboard/app-dotcom/routes/sites/site/settings/sftp-ssh/route';
import { siteSettingsSiteVisibilityRoute } from 'calypso/dashboard/app-dotcom/routes/sites/site/settings/site-visibility/route';
import { siteSettingsStaticFile404Route } from 'calypso/dashboard/app-dotcom/routes/sites/site/settings/static-file-404/route';
import { siteSettingsSubscriptionGiftingRoute } from 'calypso/dashboard/app-dotcom/routes/sites/site/settings/subscription-gifting/route';
import { siteSettingsTransferSiteRoute } from 'calypso/dashboard/app-dotcom/routes/sites/site/settings/transfer-site/route';
import { siteSettingsWebApplicationFirewallRoute } from 'calypso/dashboard/app-dotcom/routes/sites/site/settings/web-application-firewall/route';
import { siteSettingsWordPressRoute } from 'calypso/dashboard/app-dotcom/routes/sites/site/settings/wordpress/route';
import { siteSettingsWpcomLoginRoute } from 'calypso/dashboard/app-dotcom/routes/sites/site/settings/wpcom-login/route';
import { rootRoute, dashboardSitesCompatibilityRoute, siteRoute } from '../router';
import { getRouterOptions, createBrowserHistoryAndMemoryRouterSync } from '../utils/router';
import type { AppConfig } from 'calypso/dashboard/app/context';
import type { ErrorInfo } from 'react';

const settingsRoute = createRoute( {
	...siteSettingsRoute.options,
	getParentRoute: () => siteRoute,
} );

const settingsIndexRoute = createRoute( {
	getParentRoute: () => settingsRoute,
	path: '/',
} ).lazy( () =>
	import( 'calypso/dashboard/app-dotcom/routes/sites/site/settings' ).then( ( d ) =>
		createLazyRoute( 'settings' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

const siteVisibilityRoute = createRoute( {
	...siteSettingsSiteVisibilityRoute.options,
	getParentRoute: () => settingsRoute,
} ).lazy( () =>
	import( 'calypso/dashboard/app-dotcom/routes/sites/site/settings/site-visibility' ).then( ( d ) =>
		createLazyRoute( 'site-visibility' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

const aiToolsLayoutRoute = createRoute( {
	...siteSettingsAIToolsRoute.options,
	getParentRoute: () => settingsRoute,
} );

const aiToolsIndexRoute = createRoute( {
	path: '/',
	getParentRoute: () => aiToolsLayoutRoute,
} ).lazy( () =>
	import( 'calypso/dashboard/app-dotcom/routes/sites/site/settings/ai-tools' ).then( ( d ) =>
		createLazyRoute( 'ai-tools' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

const aiToolsReadRoute = createRoute( {
	path: 'read',
	getParentRoute: () => aiToolsLayoutRoute,
	head: () => ( { meta: [ { title: __( 'Read' ) } ] } ),
} ).lazy( () =>
	import( 'calypso/dashboard/app-dotcom/routes/sites/site/settings/ai-tools/read' ).then( ( d ) =>
		createLazyRoute( 'site-settings-ai-tools-read-v2' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

const aiToolsWriteRoute = createRoute( {
	path: 'write',
	getParentRoute: () => aiToolsLayoutRoute,
	head: () => ( { meta: [ { title: __( 'Write' ) } ] } ),
} ).lazy( () =>
	import( 'calypso/dashboard/app-dotcom/routes/sites/site/settings/ai-tools/write' ).then( ( d ) =>
		createLazyRoute( 'site-settings-ai-tools-write-v2' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

const aiToolsSetupRoute = createRoute( {
	path: 'setup',
	getParentRoute: () => aiToolsLayoutRoute,
	head: () => ( { meta: [ { title: __( 'Connect AI agent' ) } ] } ),
} ).lazy( () =>
	import( 'calypso/dashboard/app-dotcom/routes/sites/site/settings/ai-tools/setup' ).then( ( d ) =>
		createLazyRoute( 'site-settings-ai-tools-setup-v2' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

const subscriptionGiftingRoute = createRoute( {
	...siteSettingsSubscriptionGiftingRoute.options,
	getParentRoute: () => settingsRoute,
} ).lazy( () =>
	import( 'calypso/dashboard/app-dotcom/routes/sites/site/settings/subscription-gifting' ).then(
		( d ) =>
			createLazyRoute( 'subscription-gifting' )( {
				component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
			} )
	)
);

const wordpressRoute = createRoute( {
	...siteSettingsWordPressRoute.options,
	getParentRoute: () => settingsRoute,
} ).lazy( () =>
	import( 'calypso/dashboard/app-dotcom/routes/sites/site/settings/wordpress' ).then( ( d ) =>
		createLazyRoute( 'wordpress' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

const phpRoute = createRoute( {
	...siteSettingsPHPRoute.options,
	getParentRoute: () => settingsRoute,
} ).lazy( () =>
	import( 'calypso/dashboard/app-dotcom/routes/sites/site/settings/php' ).then( ( d ) =>
		createLazyRoute( 'php' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

const databaseRoute = createRoute( {
	// Bypass type issue by omitting the loader.
	...Object.assign( {}, siteSettingsDatabaseRoute.options, { loader: undefined } ),
	getParentRoute: () => settingsRoute,
} ).lazy( () =>
	import( 'calypso/dashboard/app-dotcom/routes/sites/site/settings/database' ).then( ( d ) =>
		createLazyRoute( 'database' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

const agencyRoute = createRoute( {
	...siteSettingsAgencyRoute.options,
	getParentRoute: () => settingsRoute,
} ).lazy( () =>
	import( 'calypso/dashboard/app-dotcom/routes/sites/site/settings/agency' ).then( ( d ) =>
		createLazyRoute( 'agency' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

const hundredYearPlanRoute = createRoute( {
	...siteSettingsHundredYearPlanRoute.options,
	getParentRoute: () => settingsRoute,
} ).lazy( () =>
	import( 'calypso/dashboard/app-dotcom/routes/sites/site/settings/hundred-year-plan' ).then(
		( d ) =>
			createLazyRoute( 'hundred-year-plan' )( {
				component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
			} )
	)
);

const primaryDataCenterRoute = createRoute( {
	...siteSettingsPrimaryDataCenterRoute.options,
	getParentRoute: () => settingsRoute,
} ).lazy( () =>
	import( 'calypso/dashboard/app-dotcom/routes/sites/site/settings/primary-data-center' ).then(
		( d ) =>
			createLazyRoute( 'primary-data-center' )( {
				component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
			} )
	)
);

const staticFile404Route = createRoute( {
	...siteSettingsStaticFile404Route.options,
	getParentRoute: () => settingsRoute,
} ).lazy( () =>
	import( 'calypso/dashboard/app-dotcom/routes/sites/site/settings/static-file-404' ).then( ( d ) =>
		createLazyRoute( 'static-file-404' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

const cachingRoute = createRoute( {
	...siteSettingsCachingRoute.options,
	getParentRoute: () => settingsRoute,
} ).lazy( () =>
	import( 'calypso/dashboard/app-dotcom/routes/sites/site/settings/caching' ).then( ( d ) =>
		createLazyRoute( 'caching' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

const defensiveModeRoute = createRoute( {
	...siteSettingsDefensiveModeRoute.options,
	getParentRoute: () => settingsRoute,
} ).lazy( () =>
	import( 'calypso/dashboard/app-dotcom/routes/sites/site/settings/defensive-mode' ).then( ( d ) =>
		createLazyRoute( 'defensive-mode' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

const sftpSshRoute = createRoute( {
	...siteSettingsSftpSshRoute.options,
	getParentRoute: () => settingsRoute,
} ).lazy( () =>
	import( 'calypso/dashboard/app-dotcom/routes/sites/site/settings/sftp-ssh' ).then( ( d ) =>
		createLazyRoute( 'sftp-ssh' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

const transferSiteRoute = createRoute( {
	// Bypass type issue by omitting the loader.
	...Object.assign( {}, siteSettingsTransferSiteRoute.options, {
		loader: undefined,
	} ),
	getParentRoute: () => settingsRoute,
} ).lazy( () =>
	import( 'calypso/dashboard/app-dotcom/routes/sites/site/settings/transfer-site' ).then( ( d ) =>
		createLazyRoute( 'transfer-site' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

const webApplicationFirewallRoute = createRoute( {
	...siteSettingsWebApplicationFirewallRoute.options,
	getParentRoute: () => settingsRoute,
} ).lazy( () =>
	import( 'calypso/dashboard/app-dotcom/routes/sites/site/settings/web-application-firewall' ).then(
		( d ) =>
			createLazyRoute( 'web-application-firewall' )( {
				component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
			} )
	)
);

const wpcomLoginRoute = createRoute( {
	...siteSettingsWpcomLoginRoute.options,
	getParentRoute: () => settingsRoute,
} ).lazy( () =>
	import( 'calypso/dashboard/app-dotcom/routes/sites/site/settings/wpcom-login' ).then( ( d ) =>
		createLazyRoute( 'wpcom-login' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

const createRouteTree = () =>
	rootRoute.addChildren( [
		siteRoute.addChildren( [
			settingsRoute.addChildren( [
				settingsIndexRoute,
				siteVisibilityRoute,
				aiToolsLayoutRoute.addChildren( [
					aiToolsIndexRoute,
					aiToolsReadRoute,
					aiToolsWriteRoute,
					aiToolsSetupRoute,
				] ),
				subscriptionGiftingRoute,
				wordpressRoute,
				phpRoute,
				databaseRoute,
				agencyRoute,
				hundredYearPlanRoute,
				primaryDataCenterRoute,
				staticFile404Route,
				cachingRoute,
				defensiveModeRoute,
				transferSiteRoute,
				sftpSshRoute,
				webApplicationFirewallRoute,
				wpcomLoginRoute,
			] ),
		] ),
		dashboardSitesCompatibilityRoute,
	] );

export const { syncBrowserHistoryToRouter, syncMemoryRouterToBrowserHistory } =
	createBrowserHistoryAndMemoryRouterSync();

export const getRouter = ( config: AppConfig ) => {
	const routeTree = createRouteTree();
	const router = new Router( {
		...getRouterOptions( config ),
		routeTree,
		defaultOnCatch: ( error: unknown, errorInfo: ErrorInfo ) => {
			handleOnCatch( error, errorInfo, router, {
				severity: calypsoConfig( 'env_id' ) === 'production' ? 'error' : 'debug',
				dashboard_backport: true,
			} );
		},
	} );

	initLogger( router );

	return router;
};

export const routerConfig = {
	...APP_CONTEXT_DEFAULT_CONFIG,
	basePath: '/',
};

export default getRouter( routerConfig );
