import { wpcom } from '../wpcom-fetcher';
import type { TipaltiIFrameUrl, TipaltiPayee } from './types';

export async function fetchTipaltiIFrameUrl( agencyId: number ): Promise< TipaltiIFrameUrl > {
	return wpcom.req.get(
		{
			path: '/agency/embeds/tipalti',
			apiNamespace: 'wpcom/v2',
		},
		{ agency_id: agencyId }
	);
}

export async function fetchTipaltiPayee( agencyId: number ): Promise< TipaltiPayee > {
	return wpcom.req.get( {
		path: `/agency/${ agencyId }/tipalti`,
		apiNamespace: 'wpcom/v2',
	} );
}
