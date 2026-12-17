import { wpcom } from '../wpcom-fetcher';
import type { SiteCopyInitialization } from './types';

export async function fetchSiteCopyInitialization(
	siteId: number
): Promise< SiteCopyInitialization > {
	return wpcom.req.get( {
		path: `/sites/${ siteId }/copy-from-site`,
		apiNamespace: 'wpcom/v2',
	} );
}
