import { wpcom } from '../wpcom-fetcher';

/**
 * Fetches the "schedule a call" link for the growth accelerator card.
 * Returns a URL string the client opens in a new tab.
 */
export async function fetchAgencyScheduleCallLink( agencyId: number ): Promise< string > {
	return wpcom.req.get( {
		path: `/agency/${ agencyId }/schedule-call-link`,
		apiNamespace: 'wpcom/v2',
	} );
}
