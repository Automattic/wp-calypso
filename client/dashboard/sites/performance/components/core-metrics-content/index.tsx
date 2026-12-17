import { Metrics } from '@automattic/api-core';
import { Stack } from '@wordpress/ui';
import { Text } from '../../../../components/text';
import { metricsNames, mapThresholdsToStatus, metricsThresholds } from '../../utils';
import { MetricScore } from '../core-metrics-score';
import { filterRecommendations } from '../performance-insights';
import CoreMetricsChart from './core-metrics-chart';
import CoreMetricsExplanation from './core-metrics-explanation';
import { CoreMetricsRecommendLink } from './core-metrics-recommend-link';
import { CoreMetricsStatusBadge } from './core-metrics-status-badge';
import type { SitePerformanceReport } from '@automattic/api-core';

export default function CoreMetricsContent( {
	report,
	activeTab,
	onRecommendationsFilterChange,
}: {
	report: SitePerformanceReport;
	activeTab: Metrics;
	onRecommendationsFilterChange: ( filter: Metrics ) => void;
} ) {
	const { audits } = report;
	const { name: displayName } = metricsNames[ activeTab ];

	const numberOfAuditsForMetric = Object.keys( audits ).filter( ( key ) =>
		filterRecommendations( activeTab, audits[ key ] )
	).length;

	const value = report[ activeTab ];
	const status = mapThresholdsToStatus( activeTab as Metrics, value );

	return (
		<Stack direction="column" gap="lg">
			<Stack gap="lg" align="flex-start" justify="space-between" wrap="wrap">
				<Stack direction="column" gap="lg" align="flex-start">
					<Stack gap="sm" align="center" justify="flex-start">
						<Text size="title" weight={ 500 } as="h2">
							{ displayName }
						</Text>
						<CoreMetricsStatusBadge value={ status } />
					</Stack>

					<MetricScore
						size={ 32 }
						metric={ activeTab as Metrics }
						status={ status }
						value={ value }
					/>

					<CoreMetricsExplanation activeTab={ activeTab } />
				</Stack>
				{ numberOfAuditsForMetric > 0 && (
					<CoreMetricsRecommendLink
						activeTab={ activeTab }
						count={ numberOfAuditsForMetric }
						onClick={ onRecommendationsFilterChange }
					/>
				) }
			</Stack>
			<CoreMetricsChart
				report={ report }
				metric={ activeTab }
				metricsThresholds={ metricsThresholds }
			/>
		</Stack>
	);
}
