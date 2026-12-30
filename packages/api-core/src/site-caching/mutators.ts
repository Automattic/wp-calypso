import { wpcom } from '../wpcom-fetcher';

export async function updateEdgeCacheStatus( siteId: number, active: boolean ): Promise< boolean > {
	return wpcom.req.post(
		{
			path: `/sites/${ siteId }/hosting/edge-cache/active`,
			apiNamespace: 'wpcom/v2',
		},
		{ active }
	);
}

export async function clearEdgeCache( siteId: number ) {
	return wpcom.req.post( {
		path: `/sites/${ siteId }/hosting/edge-cache/purge`,
		apiNamespace: 'wpcom/v2',
	} );
}

export async function clearObjectCache( siteId: number, reason: string ) {
	return wpcom.req.post(
		{
			path: `/sites/${ siteId }/hosting/clear-cache`,
			apiNamespace: 'wpcom/v2',
		},
		{ reason }
	);
}
