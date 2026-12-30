import { wpcom } from '../wpcom-fetcher';
import type { AgencyResourceEvent, AgencyResourceEventResponse } from './types';

/**
 * Records an agency's engagement with a resource.
 *
 * Fire-and-forget: callers should not block opening the resource on the
 * response.
 */
export async function recordAgencyResourceEvent(
	agencyId: number,
	event: AgencyResourceEvent
): Promise< AgencyResourceEventResponse > {
	return wpcom.req.post( {
		path: '/agency/resources/record-event',
		apiNamespace: 'wpcom/v2',
		body: { agency_id: agencyId, ...event },
	} );
}
