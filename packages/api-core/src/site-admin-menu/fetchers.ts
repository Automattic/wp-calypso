import { wpcom } from '../wpcom-fetcher';
import { AdminMenuItem, AdminMenuResponse } from './types';

export async function fetchSiteAdminMenu( siteId: number ): Promise< AdminMenuItem[] > {
	const response: AdminMenuResponse = await wpcom.req.get(
		{
			path: `/sites/${ siteId }/admin-menu/`,
			apiNamespace: 'wpcom/v2',
		},
		{ _locale: 'user' }
	);

	return Array.isArray( response ) ? response : ( response.menu ?? [] );
}
