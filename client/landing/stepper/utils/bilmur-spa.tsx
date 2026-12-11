import { useLayoutEffect } from 'react';
import { completeNavigation, startNavigation } from 'calypso/lib/bilmur-spa/module';

let pendingNavigation: { key: object; pathname: string } | undefined;
let committedPathname: string | undefined;

/**
 * Signals the start of a navigation.
 * It has to be called while the step's route renders, and not from an effect, since
 * effects run too late.
 */
export function trackNavigationStart( routeName: string, pathname: string, search: string ) {
	// A redirect while the page is loading is part of the page load, which `bilmur-spa`
	// handles directly.
	if ( committedPathname === undefined ) {
		return;
	}

	// Only a change of pathname is a navigation, same as for page views.
	// While a navigation is pending, a route for any other pathname replaces
	// it, including a redirect back to where it started.
	if ( pathname === ( pendingNavigation?.pathname ?? committedPathname ) ) {
		return;
	}

	pendingNavigation = { key: {}, pathname };
	startNavigation( routeName, pathname + search, pendingNavigation.key );
}

function trackNavigationComplete( pathname: string ) {
	committedPathname = pathname;

	if ( pendingNavigation?.pathname === pathname ) {
		completeNavigation( pendingNavigation.key );
		pendingNavigation = undefined;
	}
}

/**
 * Signals that the step at `pathname` is in the DOM, which completes the navigation that led to
 * it (if any).
 */
export function NavigationComplete( { pathname }: { pathname: string } ) {
	useLayoutEffect( () => {
		trackNavigationComplete( pathname );
	} );

	return null;
}
