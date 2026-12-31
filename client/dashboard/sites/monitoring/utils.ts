import { JetpackModules } from '@automattic/api-core';
import { queryClient, siteJetpackMonitorStatusQuery } from '@automattic/api-queries';
import { hasJetpackModule } from '../../utils/site-features';
import type { TimeRange } from './types';
import type { Site } from '@automattic/api-core';

/**
 * Whether the site can have a notice that Jetpack Monitor reports it down, so whether its Monitor
 * status is worth requesting. A site that Jetpack can't reach has its own notice.
 */
export function canHaveSiteDownNotice( site: Site ): boolean {
	return (
		! site.__inaccessible_jetpack_error &&
		!! site.is_wpcom_atomic &&
		!! site.capabilities?.manage_options &&
		!! hasJetpackModule( site, JetpackModules.MONITOR )
	);
}

/**
 * Settles the site down notice's data before the Overview paints, so the notice doesn't pop in.
 */
export async function ensureSiteDownNoticeData( site: Site ): Promise< void > {
	if ( ! canHaveSiteDownNotice( site ) ) {
		return;
	}
	await queryClient
		.fetchQuery( { ...siteJetpackMonitorStatusQuery( site.ID ), retry: false } )
		.catch( () => {
			// Without the status, the notice stays hidden.
		} );
}

export function convertTimeRangeToUnix( timeRange: number ): TimeRange {
	const start = Math.floor( new Date().getTime() / 1000 ) - timeRange * 3600;
	const end = Math.floor( new Date().getTime() / 1000 );

	return { start, end };
}

export const chartColors = [ '#3858E9', '#5BA300', '#F57600', '#B51963' ];

export function getLineChartTickNumber(
	timeRange: number,
	lessThanMediumViewport: boolean
): number | undefined {
	let numTicks: undefined | number;
	switch ( timeRange ) {
		case 168:
			numTicks = lessThanMediumViewport ? 3 : 7;
			break;
		case 72:
			numTicks = lessThanMediumViewport ? 3 : 6;
			break;
		case 24:
		case 6:
			numTicks = lessThanMediumViewport ? 4 : 12;
			break;
	}

	return numTicks;
}

export function getLineChartTickLabel(
	date: string,
	timeRange: number,
	lessThanMediumViewport: boolean
): string {
	const d = new Date( date );

	if ( timeRange <= 24 ) {
		return `${ d.getHours() }:${ d.getMinutes().toString().padStart( 2, '0' ) }`;
	}

	if ( timeRange > 72 || ( timeRange > 24 && lessThanMediumViewport ) ) {
		return `${ d.toLocaleDateString() }`;
	}

	return `${ d.toLocaleDateString() } ${ d.getHours() }:${ d
		.getMinutes()
		.toString()
		.padStart( 2, '0' ) }`;
}
