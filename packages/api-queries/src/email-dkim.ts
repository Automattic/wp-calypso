import { fetchTitanDkimRecord, fetchTitanDkimStatus } from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';

/**
 * Titan issues the DKIM key once and returns the same one on every call, but each
 * fetch still reaches Titan, so the record is never refetched while cached.
 */
export const titanDkimRecordQuery = ( domain: string ) =>
	queryOptions( {
		queryKey: [ 'titan-dkim-record', domain ],
		queryFn: () => fetchTitanDkimRecord( domain ),
		staleTime: Infinity,
		refetchOnWindowFocus: false,
		retry: false,
	} );

/**
 * Reads the server's cached DKIM checks. A domain without a cached result comes back as
 * `unknown` while the server checks it in the background.
 */
export const titanDkimStatusQuery = () =>
	queryOptions( {
		queryKey: [ 'titan-dkim-status' ],
		queryFn: () => fetchTitanDkimStatus(),
		refetchOnWindowFocus: false,
		retry: false,
	} );

/**
 * Queues a new check for every domain whose DKIM record is missing. The response is the
 * cached list, so the new results only show up in a later `titanDkimStatusQuery` fetch. It
 * isn't written to that query's cache: it could arrive after a newer poll and overwrite it.
 */
export const titanDkimStatusRecheckMutation = () =>
	mutationOptions( {
		meta: { statId: 'titan-dkim-status-recheck' },
		mutationFn: () => fetchTitanDkimStatus( { force: true } ),
	} );
