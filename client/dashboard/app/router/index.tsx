import calypsoConfig from '@automattic/calypso-config';
import { createRouter, createRoute, redirect } from '@tanstack/react-router';
import NotFound from '../404';
import UnknownError from '../500';
import { handleOnCatch } from '../logger';
import { startPerformanceTracking } from '../performance-tracking';
import { createDomainsRoutes } from './domains';
import { createEmailsRoutes } from './emails';
import { createMeRoutes } from './me';
import { oauthCallbackRoute } from './oauth-callback';
import { createPluginsRoutes } from './plugins';
import { rootRoute } from './root';
import { createSitesRoutes } from './sites';
import { startStoreRoute } from './start-store';
import type { SiteTypeFeature } from '../../utils/site-type-feature-support';
import type { AppConfig } from '../context';
import type { User } from '@automattic/api-core';
import type { ErrorInfo } from 'react';

/**
 * Module augmentation for TanStack router's staticData.
 */
declare module '@tanstack/react-router' {
	interface StaticDataRouteOption {
		/**
		 * If set, the route is only accessible when the site type supports this feature.
		 * The check is performed in siteRoute.beforeLoad against getSiteTypeFeatureSupports(site).
		 */
		requiresSiteTypeSupport?: SiteTypeFeature;
		availableToInaccessibleJetpackSites?: boolean;
		/**
		 * If true, this route is accessible without authentication.
		 * The check is performed in rootRoute.beforeLoad against the matched routes.
		 */
		allowLoggedOut?: boolean;
	}
}

interface RouteContext {
	config?: AppConfig;
	user?: User | null;
}

const indexRoute = createRoute( {
	getParentRoute: () => rootRoute,
	path: '/',
	beforeLoad: ( { context }: { context: RouteContext } ) => {
		if ( context.config ) {
			throw redirect( { to: context.config.mainRoute } );
		}
	},
} );

const createRouteTree = ( config: AppConfig ) => {
	const children = [];

	children.push( indexRoute );
	children.push( oauthCallbackRoute );

	if ( config.supports.sites ) {
		children.push( ...createSitesRoutes( config ) );
	}

	if ( config.supports.plugins ) {
		children.push( ...createPluginsRoutes() );
	}

	if ( config.supports.domains ) {
		children.push( ...createDomainsRoutes() );
	}

	if ( config.supports.emails ) {
		children.push( ...createEmailsRoutes() );
	}

	if ( config.supports.me ) {
		children.push( ...createMeRoutes( config ) );
	}

	if ( config.supports.startStoreRoute ) {
		children.push( startStoreRoute );
	}

	return rootRoute.addChildren( children );
};

export const getRouter = ( config: AppConfig ) => {
	const routeTree = createRouteTree( config );
	const router = createRouter( {
		routeTree,
		basepath: config.basePath,
		context: {
			config,
		},
		defaultErrorComponent: UnknownError,
		defaultNotFoundComponent: NotFound,
		defaultOnCatch: ( error: Error, errorInfo: ErrorInfo ) => {
			handleOnCatch( error, errorInfo, router, {
				severity: calypsoConfig( 'env_id' ) === 'dashboard-production' ? 'error' : 'debug',
				calypso_section: 'dashboard',
			} );
		},
		defaultPreload: 'intent',
		defaultPreloadStaleTime: 0,
		// Calling document.startViewTransition() ourselves is really tricky,
		// Tanstack Router knows how to do it best. Even though it says
		// "default", we can still customize it in CSS and add more transition
		// areas.
		defaultViewTransition: true,
		scrollRestoration: true,
	} );

	router.subscribe( 'onBeforeLoad', () => {
		const routeId = router.state.pendingMatches?.at( -1 )?.routeId;
		if ( routeId ) {
			startPerformanceTracking( routeId );
		}
	} );

	return router;
};
