import { wpcom } from '../wpcom-fetcher';
import type { HomeLayout, HomeLayoutSkipParams } from './types';

export async function skipHomeLayoutView(
	siteId: number,
	params: HomeLayoutSkipParams
): Promise< HomeLayout > {
	return wpcom.req.post( {
		path: `/sites/${ siteId }/home/layout/skip`,
		apiNamespace: 'wpcom/v2',
		body: params,
	} );
}
