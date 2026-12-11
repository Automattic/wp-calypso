import config from '@automattic/calypso-config';
import { useLayoutEffect } from 'react';
import { completeNavigation, setRouteName, startNavigation } from './module';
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
 *
 * A client that only finds out which route handles a navigation after it has started can pass
 * `getMatchedRouteName`, to rename the navigation once that route renders.
 */
export function createNavigationStartMiddleware(
	getRouteName: ( pathname: string ) => string,
	getMatchedRouteName?: ( context: Context ) => string | undefined
) {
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
		context.bilmurGetMatchedRouteName = getMatchedRouteName;
		next();
	};
}

/**
 * Signals that a route is in the DOM, which completes the navigation that led to it (if any).
 * `routeName` renames the navigation first.
 */
export function trackNavigationComplete( navigationKey: object | undefined, routeName?: string ) {
	hasCommittedRoute = true;

	if ( navigationKey ) {
		if ( routeName ) {
			setRouteName( routeName, navigationKey );
		}
		completeNavigation( navigationKey );
	}
}

interface NavigationCompleteProps {
	navigationKey: object | undefined;
	routeName: string | undefined;
}

function NavigationComplete( { navigationKey, routeName }: NavigationCompleteProps ) {
	useLayoutEffect( () => {
		trackNavigationComplete( navigationKey, routeName );
	}, [ navigationKey, routeName ] );

	return null;
}

/**
 * Wraps the layout that a route renders, so that committing it to the DOM completes the
 * navigation that led to the route.
 * Falls back to the unmodified layout if `bilmur-spa` is disabled.
 */
export function withNavigationComplete( context: Context ) {
	if ( ! config.isEnabled( 'bilmur-spa' ) ) {
		return context.layout;
	}

	return (
		<>
			{ context.layout }
			<NavigationComplete
				navigationKey={ context.bilmurNavigationKey }
				routeName={ context.bilmurGetMatchedRouteName?.( context ) }
			/>
		</>
	);
}
