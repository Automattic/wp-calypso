import { wpcom } from '../wpcom-fetcher';
import type { TitanDkimRecord, TitanDkimStatus } from './types';

export function fetchTitanDkimRecord( domain: string ): Promise< TitanDkimRecord > {
	return wpcom.req.get( {
		path: `/emails/titan/${ encodeURIComponent( domain ) }/dkim-record`,
		apiNamespace: 'wpcom/v2',
	} );
}

export function fetchTitanDkimStatus( { force = false } = {} ): Promise< TitanDkimStatus[] > {
	return wpcom.req.get(
		{
			path: '/emails/titan/dkim-status',
			apiNamespace: 'wpcom/v2',
		},
		force ? { force: 'true' } : {}
	);
}
