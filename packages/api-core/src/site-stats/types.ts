export interface SiteEngagementStatsResponse {
	/**
	 * Array of tuples in the format: [date, visitors, views, likes, comments],
	 * e.g. `[ '2025-04-13', 1, 3, 0, 0 ]`.
	 */
	data: Array< [ string, number, number, number, number ] >;
}

export interface SiteHourlyViewsResponse {
	/**
	 * Array of tuples in the format: [hour, views], e.g. `[ '2025-04-13 14:00:00', 3 ]`.
	 */
	data: Array< [ string, number ] >;
}

export interface SiteDailyVisitsResponse {
	/**
	 * Names the column at each index of a `data` row, e.g. `[ 'period', 'views', 'visitors' ]`.
	 */
	fields: string[];
	data: Array< [ string, ...number[] ] >;
}
