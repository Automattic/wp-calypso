import { wpcom } from '../wpcom-fetcher';
import type { AgencyApiResponse, AgencyProgramStats } from './types';

export async function fetchAgency(): Promise< AgencyApiResponse > {
	return wpcom.req.get( {
		path: '/agency',
		apiNamespace: 'wpcom/v2',
	} );
}

export async function fetchAgencyProgramStats(): Promise< AgencyProgramStats > {
	return wpcom.req.get( {
		path: '/agency/stats',
		apiNamespace: 'wpcom/v2',
	} );
}
