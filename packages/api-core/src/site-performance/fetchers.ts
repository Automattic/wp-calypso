import { wpcom } from '../wpcom-fetcher';
import type {
	BasicMetricsData,
	PerformanceMetricAudit,
	SitePerformanceInsights,
	SitePerformancePage,
} from './types';

export async function fetchBasicMetrics( url: string ): Promise< BasicMetricsData > {
	return wpcom.req.get(
		{
			path: '/site-profiler/metrics/basic',
			apiNamespace: 'wpcom/v2',
		},
		// Important: advance=1 is needed to get the `token` and request advanced metrics.
		{ url, advance: '1' }
	);
}

export async function fetchSitePerformanceInsights(
	url: string,
	token: string
): Promise< SitePerformanceInsights > {
	return wpcom.req.get(
		{
			path: '/site-profiler/metrics/advanced/insights',
			apiNamespace: 'wpcom/v2',
		},
		{ url, advance: '1', hash: token }
	);
}

export const fetchSitePerformancePages = async (
	siteId: number
): Promise< SitePerformancePage[] > => {
	return wpcom.req.get( {
		path: `/sites/${ siteId }/site-profiler/pages`,
		apiNamespace: 'wpcom/v2',
	} );
};

interface A2APart {
	type?: string;
	text?: string;
}

export async function fetchOdieAssistantPerformanceProfiler( {
	hash,
	insight,
	isWpcom,
	locale,
	device,
}: {
	hash: string;
	insight: PerformanceMetricAudit;
	isWpcom: boolean;
	locale?: string;
	device?: string;
} ) {
	const response = await wpcom.req.post(
		{
			path: '/ai/agent/performance-audits',
			apiNamespace: 'wpcom/v2',
		},
		{},
		{
			jsonrpc: '2.0',
			id: 1,
			method: 'message/send',
			params: {
				message: {
					role: 'user',
					parts: [
						{ type: 'text', text: 'Recommend a fix for this performance audit.' },
						{
							type: 'data',
							data: {
								clientContext: {
									constructorArguments: {
										hash,
										insight,
										is_wpcom: isWpcom,
										device_strategy: device,
										locale,
									},
								},
							},
						},
					],
				},
			},
		}
	);

	const parts: A2APart[] = response?.result?.status?.message?.parts ?? [];
	const textPart = parts.find( ( part ) => part.type === 'text' );

	return {
		messages: textPart?.text ?? '',
		// A2A returns a session UUID instead of a numeric chat id; it is logged as
		// chat_id on the rating Tracks events.
		chatId: response?.result?.sessionId ?? '',
	};
}
