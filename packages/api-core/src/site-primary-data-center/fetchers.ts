import { wpcom } from '../wpcom-fetcher';
import type { DataCenterOption } from './types';

export async function fetchPrimaryDataCenter( siteId: number ): Promise< DataCenterOption | null > {
	return wpcom.req.get( {
		path: `/sites/${ siteId }/hosting/geo-affinity`,
		apiNamespace: 'wpcom/v2',
	} );
}
