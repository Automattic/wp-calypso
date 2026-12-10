import { useLocation, useMatch } from 'react-router-dom';
import { NavigationComplete, trackNavigationStart } from 'calypso/lib/bilmur-spa/react-router';
import { useRoutePath } from './tracks/record-page-view';
import type { ReactNode } from 'react';

/**
 * Wraps the app's routes and signals the navigations between them.
 * Navigations use the same names as page views (e.g. `/subscriptions/site/:blogId`).
 */
export function TrackNavigations( { children }: { children: ReactNode } ) {
	const { pathname, search } = useLocation();
	const routeName = useRoutePath();
	// `/subscriptions` is just a redirect to the Sites tab, so don't complete the navigation on this route.
	const isRedirect = useMatch( '/subscriptions' ) !== null;

	trackNavigationStart( routeName, pathname, search );

	return (
		<>
			{ children }
			{ ! isRedirect && <NavigationComplete pathname={ pathname } /> }
		</>
	);
}
