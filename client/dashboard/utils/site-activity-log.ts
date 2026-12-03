import { buildTimeRangeInSeconds } from '../sites/logs/utils';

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
