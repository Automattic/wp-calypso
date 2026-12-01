import { wpcom } from '../wpcom-fetcher';
import type { HomeLayout } from './types';

/** Skips a view for good; the answer is the layout's next view. */
export async function skipHomeLayoutView( siteId: number, view: string ): Promise< HomeLayout > {
	return wpcom.req.post( {
		path: `/sites/${ siteId }/home/layout/skip`,
		apiNamespace: 'wpcom/v2',
		body: { view },
	} );
}
