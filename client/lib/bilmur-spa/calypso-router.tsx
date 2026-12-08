import config from '@automattic/calypso-config';
import { useLayoutEffect, type ReactNode } from 'react';
import { completeNavigation, startNavigation } from './module';
import type { Context } from '@automattic/calypso-router';

export const UNKNOWN_ROUTE_NAME = 'unknown';

// Navigation key for the latest navigation.
let currentNavigationKey: object | undefined;

// The pathname and query of the latest navigation.
let lastRoutePath: string | undefined;

// Whether a route has been committed to the DOM yet.
let hasCommittedRoute = false;

/**
 * Creates the route middleware that signals the start of a navigation, which `getRouteName`
 * names after its pathname. The middleware has to run before the route handlers, so that the
 * time they take is part of the navigation.
 */
export function createNavigationStartMiddleware( getRouteName: ( pathname: string ) => string ) {
	return function trackNavigationStart( context: Context, next: () => void ) {
		const { pathname, search } = new URL( context.canonicalPath, window.location.origin );
		const routePath = pathname + search;
		const isSamePath = routePath === lastRoutePath;
		lastRoutePath = routePath;

		// The page load is measured on its own. A dispatch of the path that's already showing is a
		// refresh or a change of hash, and keeps the key of the navigation that led there.
		if ( hasCommittedRoute && ! context.init && ! isSamePath ) {
			currentNavigationKey = {};
			startNavigation( getRouteName( pathname ), routePath, currentNavigationKey );
		}

		context.bilmurNavigationKey = currentNavigationKey;
		next();
	};
}

/**
 * Signals that a route is in the DOM, which completes the navigation that led to it (if any).
 */
export function trackNavigationComplete( navigationKey: object | undefined ) {
	hasCommittedRoute = true;

	if ( navigationKey ) {
		completeNavigation( navigationKey );
	}
}

function NavigationComplete( { navigationKey }: { navigationKey: object | undefined } ) {
	useLayoutEffect( () => {
		trackNavigationComplete( navigationKey );
	}, [ navigationKey ] );

	return null;
}

/**
 * Wraps a route's layout so that committing it to the DOM completes its navigation.
 * Falls back to the unmodified layout if `bilmur-spa` is disabled.
 */
export function withNavigationComplete( layout: ReactNode, navigationKey: object | undefined ) {
	if ( ! config.isEnabled( 'bilmur-spa' ) ) {
		return layout;
	}

	return (
		<>
			{ layout }
			<NavigationComplete navigationKey={ navigationKey } />
		</>
	);
}
