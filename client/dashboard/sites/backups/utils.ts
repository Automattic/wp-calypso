import { isSelfHostedJetpackConnected } from '../../utils/site-types';
import { buildTimeRangeInSeconds } from '../logs/utils';
import type { Site } from '@automattic/api-core';

// The Activity Log entries a successful backup ends with.
export const SUCCESSFUL_BACKUP_ACTIVITIES = [
	'rewind__backup_complete_full',
	'rewind__backup_complete_initial',
	'rewind__backup_only_complete_full',
	'rewind__backup_only_complete_initial',
];

export function getBackupUrl( site: Site ) {
	if ( isSelfHostedJetpackConnected( site ) ) {
		return `https://cloud.jetpack.com/backup/${ site.slug }`;
	}

	return `/sites/${ site.slug }/backups`;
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
