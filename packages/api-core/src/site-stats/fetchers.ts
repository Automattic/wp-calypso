import { wpcom } from '../wpcom-fetcher';
import type {
	SiteDailyVisitsResponse,
	SiteEngagementStatsResponse,
	SiteHourlyViewsResponse,
} from './types';

export async function fetchSiteEngagementStats(
	siteId: number
): Promise< SiteEngagementStatsResponse > {
	return wpcom.req.get( `/sites/${ siteId }/stats/visits`, {
		unit: 'day',
		quantity: 14,
		stat_fields: [ 'visitors', 'views', 'likes', 'comments' ].join( ',' ),
	} );
}

export async function fetchSiteEngagementMonthlyStats(
	siteId: number
): Promise< SiteEngagementStatsResponse > {
	return wpcom.req.get( `/sites/${ siteId }/stats/visits`, {
		unit: 'month',
		quantity: 24,
		stat_fields: [ 'visitors', 'views', 'likes', 'comments' ].join( ',' ),
	} );
}

export async function fetchSiteHourlyViews( siteId: number ): Promise< SiteHourlyViewsResponse > {
	return wpcom.req.get( `/sites/${ siteId }/stats/visits`, {
		unit: 'hour',
		quantity: 48,
		stat_fields: 'views',
	} );
}

export async function fetchSiteDailyVisits(
	siteId: number,
	days: number
): Promise< SiteDailyVisitsResponse > {
	return wpcom.req.get( `/sites/${ siteId }/stats/visits`, {
		unit: 'day',
		quantity: days,
		stat_fields: 'views,visitors',
	} );
}
