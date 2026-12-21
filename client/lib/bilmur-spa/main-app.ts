import config from '@automattic/calypso-config';
import { parseRoutePattern } from '@automattic/calypso-router';
import { removeLocaleFromPathLocaleInFront } from '@automattic/i18n-utils';
import isSectionEnabled from 'calypso/sections-filter';
import { getSections } from 'calypso/sections-helper';
import { pathToRegExp } from 'calypso/utils';
import { createNavigationStartMiddleware, UNKNOWN_ROUTE_NAME } from './calypso-router';
import type { Context } from '@automattic/calypso-router';

interface SectionDefinition {
	name: string;
	paths: string[];
	envId?: string[];
}

// The different locale parameter names used in route patterns.
const LOCALE_PARAMETERS = [ 'lang', 'locale' ];

// The pattern only gets matched once a section loads, and until then, all we know is the
// base section path (e.g. `/reader/*`).
// This method returns that base path in a standard format, leaving out the locale (so e.g.
// `/fr/themes` gets turned into `/themes`).
function getSectionRouteName( pathname: string ) {
	const pathnameWithoutLocale = removeLocaleFromPathLocaleInFront( decodeURIComponent( pathname ) );
	const sections: SectionDefinition[] = getSections();

	for ( const section of sections ) {
		if (
			! isSectionEnabled( section ) ||
			( section.envId && ! section.envId.includes( config( 'env_id' ) ) )
		) {
			continue;
		}

		for ( const path of section.paths ) {
			const pattern = pathToRegExp( path );
			if ( typeof pattern === 'string' ) {
				if ( pathnameWithoutLocale === pattern ) {
					return pattern;
				}
			} else if ( pattern.test( pathnameWithoutLocale ) ) {
				// Remove regular expressions in section paths.
				const [ plainStart ] = path.match( /^(\/[\w-]+)*/ ) ?? [ '' ];
				return `${ plainStart }/*`;
			}
		}
	}

	return UNKNOWN_ROUTE_NAME;
}

// Once a section loads and a route gets matched, we now have a better name to use.
// This method returns the route pattern in a standard format, leaving out the locale
// (so e.g. `/:lang(af|ar)?/themes/:tier(free|premium)?` gets turned into `/themes/:tier?`).
function getMatchedRouteName( context: Context ) {
	const pattern: string | undefined = context.currentRoutePattern;

	// If we don't have a specific pattern match inside the section, keep the initial
	// route name provided at `startNavigation`.
	if ( ! pattern || pattern.startsWith( '/^' ) ) {
		return undefined;
	}

	const routeName = parseRoutePattern( pattern )
		.map( ( token ) => {
			if ( typeof token === 'string' ) {
				return token;
			}

			// A group or a `*`.
			if ( typeof token.name === 'number' ) {
				return `${ token.prefix }*`;
			}

			if ( LOCALE_PARAMETERS.includes( token.name ) ) {
				return '';
			}

			return `${ token.prefix }:${ token.name }${ token.optional ? '?' : '' }`;
		} )
		.join( '' );

	return routeName || '/';
}

/**
 * Route middleware that signals the start of a navigation and names it after the matched pattern.
 */
export const trackNavigationStart = createNavigationStartMiddleware(
	getSectionRouteName,
	getMatchedRouteName
);
