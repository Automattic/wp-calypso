import { wpcom } from '../wpcom-fetcher';

/**
 * Checks whether the site can redirect to a destination, given as a domain with an optional path and scheme.
 */
export const domainCanRedirect = ( siteId: number, destination: string ) => {
	const url = /^https?:\/\//i.test( destination ) ? destination : `http://${ destination }`;
	return wpcom.req.get(
		`/domains/${ siteId }/${ encodeURIComponent( url.toLowerCase() ) }/can-redirect`
	);
};
