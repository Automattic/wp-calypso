import config from '@automattic/calypso-config';
import isSectionEnabled from 'calypso/sections-filter';
import { getSections } from 'calypso/sections-helper';
import { pathToRegExp } from 'calypso/utils';
import { createNavigationStartMiddleware, UNKNOWN_ROUTE_NAME } from './calypso-router';

interface SectionDefinition {
	name: string;
	paths: string[];
	envId?: string[];
}

// Determine how to name a route, based on path matching.
function getRouteName( pathname: string ) {
	const decodedPathname = decodeURIComponent( pathname );
	const sections: SectionDefinition[] = getSections();
	const section = sections.find(
		( candidate ) =>
			isSectionEnabled( candidate ) &&
			( ! candidate.envId || candidate.envId.includes( config( 'env_id' ) ) ) &&
			candidate.paths.some( ( path ) => {
				const pattern = pathToRegExp( path );
				return typeof pattern === 'string'
					? decodedPathname === pattern
					: pattern.test( decodedPathname );
			} )
	);

	return section?.name ?? UNKNOWN_ROUTE_NAME;
}

/**
 * Route middleware that signals the start of a navigation, named after the section it leads to.
 */
export const trackNavigationStart = createNavigationStartMiddleware( getRouteName );
