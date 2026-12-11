import {
	fetchSiteDailyVisits,
	fetchSiteEngagementStats,
	fetchSiteEngagementMonthlyStats,
	fetchSiteHourlyViews,
} from '@automattic/api-core';
import { queryOptions } from '@tanstack/react-query';

export interface EngagementStatsDataPoint {
	visitors: number;
	views: number;
	likes: number;
	comments: number;
}

export interface EngagementStats {
	currentData: EngagementStatsDataPoint;
	previousData: EngagementStatsDataPoint;
}

export const siteEngagementStatsQuery = ( siteId: number ) =>
	queryOptions( {
		queryKey: [ 'site', siteId, 'engagement-stats' ],
		queryFn: () => fetchSiteEngagementStats( siteId ),
		select: ( { data: stats } ) => {
			// We need to normalize the returned data. We ask for 14 days of data (quantity:14)
			// and we get a response with an array of data like: `[ '2025-04-13', 1, 3, 0, 0 ]`.
			// Each number in the response is referring to the order of the field provided in `stat_fields`.
			// The returned array is sorted with ascending date order, so we need to use the last 7 entries
			// for our current data and the first 7 entries for the previous data.
			// Noting that we can't use `unit:'week'` because the API has a specific behavior for start/end of weeks.
			const calculateStats = ( data: typeof stats ) =>
				data.reduce(
					( accumulator, [ , visitors, views, likes, comments ] ) => {
						accumulator.visitors += Number( visitors );
						accumulator.views += Number( views );
						accumulator.likes += Number( likes );
						accumulator.comments += Number( comments );
						return accumulator;
					},
					{ visitors: 0, views: 0, likes: 0, comments: 0 } as EngagementStatsDataPoint
				);

			const dataLength = stats.length;
			const currentData = calculateStats( stats.slice( Math.max( 0, dataLength - 7 ) ) );
			const previousData = calculateStats( stats.slice( 0, Math.max( 0, dataLength - 7 ) ) );
			return { previousData, currentData };
		},
	} );

export const siteEngagementMonthlyAverageStatsQuery = ( siteId: number ) =>
	queryOptions( {
		queryKey: [ 'site', siteId, 'engagement-stats' ],
		queryFn: () => fetchSiteEngagementMonthlyStats( siteId ),
		select: ( { data: stats } ) => {
			const calculateStats = ( data: typeof stats ) =>
				data.reduce(
					( accumulator, [ , visitors, views, likes, comments ] ) => {
						accumulator.visitors += Number( visitors );
						accumulator.views += Number( views );
						accumulator.likes += Number( likes );
						accumulator.comments += Number( comments );
						return accumulator;
					},
					{ visitors: 0, views: 0, likes: 0, comments: 0 } as EngagementStatsDataPoint
				);
			const average = ( data: EngagementStatsDataPoint, quantity: number ) => ( {
				visitors: data.visitors / quantity,
				views: data.views / quantity,
				likes: data.likes / quantity,
				comments: data.comments / quantity,
			} );

			return average( calculateStats( stats.slice( Math.max( 0, 24 ) ) ), 24 );
		},
	} );

export const siteHourlyViewsQuery = ( siteId: number ) =>
	queryOptions( {
		queryKey: [ 'site', siteId, 'hourly-views' ],
		queryFn: async () => {
			const { data } = await fetchSiteHourlyViews( siteId );
			return data.map( ( [ , views ] ) => views );
		},
	} );

export interface SiteDailyVisits {
	views: number[];
	visitors: number[];
}

export const siteDailyVisitsQuery = ( siteId: number, days: number ) =>
	queryOptions( {
		queryKey: [ 'site', siteId, 'daily-visits', days ],
		// Reuse a copy from the last few minutes, so opening the panel does not refetch.
		staleTime: 5 * 60 * 1000,
		// Show the error after one failed fetch, as wp-admin does.
		retry: false,
		queryFn: async (): Promise< SiteDailyVisits > => {
			const { fields, data } = await fetchSiteDailyVisits( siteId, days );
			const column = ( name: string ) => {
				const index = fields.indexOf( name );
				if ( index === -1 ) {
					throw new Error( `Missing stats column: ${ name }` );
				}
				const values = data.map( ( row ) => Number( row[ index ] ) || 0 );
				// A site with less history can get fewer rows; count the missing days as 0, as wp-admin does.
				return [ ...Array( days ).fill( 0 ), ...values ].slice( -days );
			};
			return { views: column( 'views' ), visitors: column( 'visitors' ) };
		},
	} );
