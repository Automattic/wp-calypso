import { wpcom } from '../wpcom-fetcher';

export async function fetchEdgeCacheStatus( siteId: number ): Promise< boolean > {
	return wpcom.req.get( {
		path: `/sites/${ siteId }/hosting/edge-cache/active`,
		apiNamespace: 'wpcom/v2',
	} );
}
