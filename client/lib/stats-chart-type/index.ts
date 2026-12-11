export type ChartType = 'bar' | 'line';

// Per site, in the viewer's browser. Premium Analytics reads the same key for its traffic
// chart's default, and the wp-admin dashboard widget and both toolbar charts (the omnibar's
// and Jetpack's admin bar) follow it too.
const storageKey = ( siteId: number ) => `jetpack_stats_chart_type_${ siteId }`;

// Fired on `window` after a save, so a chart on screen beside the Stats page follows the switch.
export const CHART_TYPE_CHANGE_EVENT = 'jetpack-stats-chart-type-change';

/**
 * The chart type the viewer saved for this site, or null when there is none.
 * @param siteId The site id.
 * @returns Bars, lines, or null.
 */
export function readSavedChartType( siteId: number ): ChartType | null {
	try {
		const stored = localStorage.getItem( storageKey( siteId ) );
		return 'bar' === stored || 'line' === stored ? stored : null;
	} catch {
		// `localStorage` throws outright where site data is blocked.
		return null;
	}
}

/**
 * Saves the viewer's choice for this site and announces it.
 * @param siteId    The site id.
 * @param chartType Bars or lines.
 */
export function saveChartType( siteId: number, chartType: ChartType ) {
	try {
		localStorage.setItem( storageKey( siteId ), chartType );
		window.dispatchEvent( new CustomEvent( CHART_TYPE_CHANGE_EVENT, { detail: { siteId } } ) );
	} catch {
		// Nothing to save into; the page keeps the choice in state until it is reloaded.
	}
}
