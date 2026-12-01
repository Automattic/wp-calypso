import { wpcom } from '../wpcom-fetcher';
import type { HomeLayout } from './types';

export async function fetchHomeLayout( siteId: number ): Promise< HomeLayout > {
	return wpcom.req.get( {
		path: `/sites/${ siteId }/home/layout`,
		apiNamespace: 'wpcom/v2',
	} );
}
