import { fetchSiteStarter, fetchSiteStarters, isWpError } from '@automattic/api-core';
import { queryOptions } from '@tanstack/react-query';

const STALE_TIME = 5 * 60 * 1000;

function retryUnlessNotFound( failureCount: number, error: unknown ) {
	if ( isWpError( error ) && error.statusCode === 404 ) {
		return false;
	}

	return failureCount < 3;
}

export const siteStartersQuery = ( locale: string, category?: string ) =>
	queryOptions( {
		queryKey: [ 'site-starters', 'list', locale, category ?? null ],
		queryFn: () => fetchSiteStarters( locale, category ),
		staleTime: STALE_TIME,
		retry: retryUnlessNotFound,
	} );

export const siteStarterQuery = ( locale: string, slug: string ) =>
	queryOptions( {
		queryKey: [ 'site-starters', 'starter', locale, slug ],
		queryFn: () => fetchSiteStarter( locale, slug ),
		staleTime: STALE_TIME,
		retry: retryUnlessNotFound,
	} );
