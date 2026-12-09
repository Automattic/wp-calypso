import { isDashboardBackport } from '../../utils/is-dashboard-backport';
import { wpcomLink } from '../../utils/link';
import { isSelfHostedJetpackConnected } from '../../utils/site-types';
import { buildTimeRangeInSeconds } from '../logs/utils';
import type { Site } from '@automattic/api-core';

export function getBackupUrl( site: Site ) {
	if ( isSelfHostedJetpackConnected( site ) ) {
		return `https://cloud.jetpack.com/backup/${ site.slug }`;
	}

	return isDashboardBackport()
		? wpcomLink( `/backup/${ site.slug }` )
		: `/sites/${ site.slug }/backups`;
}

/**
 * Serialize site calendar days, held as browser-local Dates, to the UTC ISO instants
 * the Backups API expects for the start and end of those days in the site's time zone.
 */
export function buildTimeRangeForActivityLog(
	start: Date,
	end: Date,
	timezoneString?: string,
	gmtOffset?: number
): { after: string; before: string } {
	const { startSec, endSec } = buildTimeRangeInSeconds( start, end, timezoneString, gmtOffset );

	return {
		after: new Date( startSec * 1000 ).toISOString(),
		before: new Date( endSec * 1000 ).toISOString(),
	};
}
