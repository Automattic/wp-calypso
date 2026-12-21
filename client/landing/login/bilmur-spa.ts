import { removeLocaleFromPath } from '@automattic/i18n-utils';
import {
	createNavigationStartMiddleware,
	UNKNOWN_ROUTE_NAME,
} from 'calypso/lib/bilmur-spa/calypso-router';

// Login's paths are made up of fixed segments, other than the locale they can end with.
export function getRouteName( pathname: string ) {
	const path = removeLocaleFromPath( pathname );
	return /^\/log-in(\/|$)/.test( path ) ? path : UNKNOWN_ROUTE_NAME;
}

/**
 * Route middleware that signals the start of a navigation, named after the path it leads to,
 * without its locale (e.g. `/log-in/authenticator`).
 */
export const trackNavigationStart = createNavigationStartMiddleware( getRouteName );
