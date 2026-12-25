import {
	fetchBasicMetrics,
	fetchOdieAssistantPerformanceProfiler,
	fetchSitePerformanceInsights,
	fetchSitePerformancePages,
} from '@automattic/api-core';
import { queryOptions } from '@tanstack/react-query';
import type { PerformanceMetricAudit } from '@automattic/api-core';

export const basicMetricsQuery = ( url: string ) =>
	queryOptions( {
		queryKey: [ 'performance', url, 'basic-metrics' ],
		queryFn: () => fetchBasicMetrics( url ),
	} );

export const sitePerformanceInsightsQuery = ( url: string, token: string ) =>
	queryOptions( {
		queryKey: [ 'performance', url, token ],
		queryFn: () => fetchSitePerformanceInsights( url, token ),
		refetchInterval: ( query ) => {
			if ( query.state.data?.pagespeed?.status === 'completed' || query.state.error ) {
				return false;
			}
			return 5000;
		},
	} );

export function sitePerformancePagesQuery( siteId: number ) {
	return queryOptions( {
		queryKey: [ 'sites', siteId, 'performance-pages' ],
		queryFn: () => fetchSitePerformancePages( siteId ),
	} );
}

export const odieAssistantPerformanceProfilerQuery = ( {
	insight,
	hash,
	isWpcom,
	locale,
	device,
}: {
	insight: PerformanceMetricAudit;
	hash: string;
	isWpcom: boolean;
	locale?: string;
	device?: string;
} ) => {
	return queryOptions( {
		// eslint-disable-next-line @tanstack/query/exhaustive-deps
		queryKey: [ 'support', 'chat', hash, insight.title, isWpcom, locale, device ],
		queryFn: () =>
			fetchOdieAssistantPerformanceProfiler( {
				hash,
				insight,
				isWpcom,
				locale,
				device,
			} ),
		retry: false,
		refetchOnWindowFocus: false,
		staleTime: 1000 * 60 * 5, // 5 minutes
	} );
};
