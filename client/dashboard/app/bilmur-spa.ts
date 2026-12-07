import { isEnabled } from '@automattic/calypso-config';
import { completeNavigation, startNavigation } from 'calypso/lib/bilmur-spa/module';
import { normalizeRouteId } from './performance-tracking';
import type { AnyRouter } from '@tanstack/react-router';

function getRouteName( router: AnyRouter, pathname: string ) {
	const [ , , foundRoute ] = router.getMatchedRoutes( pathname );
	const routeId = foundRoute?.id;
	if ( ! routeId ) {
		return 'unknown';
	}
	// The id of the index route is just a slash, which normalizing removes.
	return normalizeRouteId( routeId ) || '/';
}

/**
 * Signals the router's navigations to `bilmur-spa`, named after the route they lead to.
 */
export function trackNavigations( router: AnyRouter ) {
	if ( ! isEnabled( 'bilmur-spa' ) ) {
		return;
	}

	// The navigation that was signalled and isn't in the DOM yet.
	let pendingNavigation: { key: object; routePath: string } | undefined;

	router.subscribe( 'onBeforeNavigate', ( { fromLocation, toLocation, pathChanged } ) => {
		// Until the first location has resolved, the page is still loading. A redirect at that
		// point is part of the page load, which `bilmur-spa` reports by itself.
		if ( ! fromLocation ) {
			return;
		}

		const routePath = toLocation.pathname + toLocation.searchStr;

		// Only a change of path is a navigation, same as for page views: search params and the
		// hash hold the state of a page. While a navigation is pending, though, a load of any
		// other location replaces it, including a redirect back to where it started.
		const isNavigation = pendingNavigation
			? pendingNavigation.routePath !== routePath
			: pathChanged;
		if ( ! isNavigation ) {
			return;
		}

		pendingNavigation = { key: {}, routePath };
		startNavigation(
			getRouteName( router, toLocation.pathname ),
			routePath,
			pendingNavigation.key
		);
	} );

	// Emitted once React has committed the matches of the latest load, and never for a load
	// that got replaced by another one.
	router.subscribe( 'onRendered', () => {
		if ( pendingNavigation ) {
			completeNavigation( pendingNavigation.key );
			pendingNavigation = undefined;
		}
	} );
}
