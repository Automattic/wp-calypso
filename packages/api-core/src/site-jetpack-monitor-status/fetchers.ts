import { isWpError } from '../error';
import { wpcom } from '../wpcom-fetcher';
import type { SiteJetpackMonitorStatus } from './types';

export async function fetchSiteJetpackMonitorStatus(
	siteId: number
): Promise< SiteJetpackMonitorStatus | null > {
	try {
		return await wpcom.req.get( {
			path: `/sites/${ siteId }/jetpack-monitor-status`,
			apiNamespace: 'wpcom/v2',
		} );
	} catch ( error ) {
		// Monitor is off.
		if ( isWpError( error ) && error.statusCode === 400 ) {
			return null;
		}
		throw error;
	}
}
