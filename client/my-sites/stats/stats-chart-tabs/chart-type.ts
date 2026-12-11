import { isMobile } from '@automattic/viewport';
import { readSavedChartType, type ChartType } from 'calypso/lib/stats-chart-type';

export {
	CHART_TYPE_CHANGE_EVENT,
	saveChartType,
	type ChartType,
} from 'calypso/lib/stats-chart-type';

/**
 * How the viewer draws this site's traffic chart: the choice saved from the Stats page, or
 * the page's own default when there is none, bars, and lines on a phone.
 * @param siteId         The current site id.
 * @param isMobileScreen Whether the viewport is below the mobile breakpoint.
 * @returns Bars or lines.
 */
export function readChartType(
	siteId: number | null | undefined,
	isMobileScreen = isMobile()
): ChartType {
	if ( ! siteId ) {
		return 'bar';
	}

	return readSavedChartType( siteId ) ?? ( isMobileScreen ? 'line' : 'bar' );
}
