import { wpcom } from '../wpcom-fetcher';
import { AdminBarResponse } from './types';

export async function fetchDashboardAdminBar(): Promise< AdminBarResponse > {
	return wpcom.req.get(
		{
			path: '/dashboard/admin-bar',
			apiNamespace: 'wpcom/v2',
		},
		{ _locale: 'user' }
	);
}
