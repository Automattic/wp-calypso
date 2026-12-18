import { Metrics } from '@automattic/api-core';
import { CustomSelectControl, Panel, PanelBody } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useCallback, useMemo } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { Heading } from '../../../../components/heading';
import { Text } from '../../../../components/text';
import { VIEWPORT_BREAKPOINTS } from '../../constants';
import { metricsNames } from '../../utils';
import { PerformanceInsightTitle, PerformanceInsight } from '../performance-insight';
import type { DeviceToggleType } from '../../types';
import type { SitePerformanceReport, PerformanceMetricAudit } from '@automattic/api-core';

export type CustomSelectControlOption = {
	key: Metrics;
	name: string;
	hint: string;
};

export const filterRecommendations = (
	selectedFilter: Metrics,
	audit?: PerformanceMetricAudit
) => {
	return (
		selectedFilter === 'overall_score' ||
		audit?.metricSavings?.hasOwnProperty(
			selectedFilter.toUpperCase() as keyof typeof audit.metricSavings
		)
	);
};

const highImpactAudits = [
	'render-blocking-resources',
	'uses-responsive-images',
	'uses-optimized-images',
	'offscreen-images',
	'server-response-time',
	'mainthread-work-breakdown',
	'largest-contentful-paint-element',
];

const tipAudits = [
	'uses-responsive-images',
	'uses-long-cache-ttl',
	'server-response-time',
	'render-blocking-resources',
	'unminified-css',
];

function getSubtitleText( selectedFilter: Metrics, numRecommendations: number ) {
	if ( numRecommendations ) {
		if ( selectedFilter === 'overall_score' ) {
			return sprintf(
				/* translators: %d is the number of recommendations */
				_n(
					'We found %d thing you can do for improving your page.',
					'We found %d things you can do for improving your page.',
					numRecommendations
				),
				numRecommendations
			);
		}
		return sprintf(
			/* translators: %(numRecommendations)d is the number of recommendations, %(metric)s is the metric name */
			_n(
				'We found %(numRecommendations)d thing you can do for improving %(metric)s.',
				'We found %(numRecommendations)d things you can do for improving %(metric)s.',
				numRecommendations
			),
			{
				numRecommendations,
				metric: metricsNames[ selectedFilter as keyof typeof metricsNames ]?.name,
			}
		);
	}

	if ( selectedFilter === 'overall_score' ) {
		return __(
			"Great job! We didn't find any recommendations for improving the speed of your page."
		);
	}

	return sprintf(
		/* translators: %(metric)s is the metric name */
		"Great job! We didn't find any recommendations for improving %(metric)s.",
		{
			metric: metricsNames[ selectedFilter as keyof typeof metricsNames ]?.name,
		}
	);
}

const sortHighImpactAudits = ( a: string, b: string ) =>
	highImpactAudits.indexOf( b ) - highImpactAudits.indexOf( a );

export default function PerformanceInsights( {
	report,
	device,
	selectedFilter,
	hash,
	onFilterChange,
}: {
	report: SitePerformanceReport;
	device: DeviceToggleType;
	selectedFilter: Metrics;
	hash: string;
	onFilterChange: ( filter: Metrics ) => void;
} ) {
	const { recordTracksEvent } = useAnalytics();
	const isDesktop = useViewportMatch( VIEWPORT_BREAKPOINTS.desktop );
	const { audits, fullPageScreenshot, is_wpcom } = report;

	const options: CustomSelectControlOption[] = Object.keys( metricsNames ).map( ( key: string ) => {
		const metricKey = key as Metrics;
		let label = metricsNames[ metricKey ]?.name;

		if ( metricKey === 'overall_score' ) {
			label = __( 'All recommendations' );
		}

		return {
			name: label,
			key: metricKey,
			hint: Object.keys( audits )
				.filter( ( auditKey ) => filterRecommendations( metricKey, audits[ auditKey ] ) )
				.length.toString(),
		};
	} );

	const getSelectedOption = useCallback( () => {
		return options.find( ( option: CustomSelectControlOption ) => option.key === selectedFilter );
	}, [ selectedFilter, options ] );

	const filteredAudits = useMemo( () => {
		return Object.keys( audits )
			.filter( ( key ) => filterRecommendations( selectedFilter, audits[ key ] ) )
			.sort( sortHighImpactAudits );
	}, [ audits, selectedFilter ] );

	const onFilter = ( item: CustomSelectControlOption ) => {
		recordTracksEvent( 'calypso_dashboard_performance_profiler_recommendations_filter_change', {
			filter: item.key,
		} );

		onFilterChange( item.key as Metrics );
	};

	return (
		<Stack direction="column" gap="lg">
			<Stack
				gap="lg"
				align="flex-start"
				justify={ isDesktop ? 'space-between' : 'flex-start' }
				wrap="wrap"
			>
				<Stack direction="column" gap="sm">
					<Heading level={ 2 } variant="heading-lg">
						{ __( 'Personalized recommendations' ) }
					</Heading>
					<Text tone="muted">{ getSubtitleText( selectedFilter, filteredAudits.length ) }</Text>
				</Stack>
				<div style={ { width: isDesktop ? '250px' : '100%' } }>
					<CustomSelectControl
						label={ __( 'Recommendations' ) }
						value={ getSelectedOption() }
						options={ options }
						hideLabelFromVision
						onChange={ ( { selectedItem } ) => onFilter( selectedItem ) }
						__next40pxDefaultSize
					/>
				</div>
			</Stack>
			<Panel>
				{ filteredAudits.map( ( key, i ) => (
					<PanelBody
						key={ key }
						title={
							(
								<PerformanceInsightTitle
									insight={ audits[ key ] }
									index={ i + 1 }
									isHightImpact={ highImpactAudits.includes( key ) }
								/>
							 ) as unknown as string
						}
						initialOpen={ false }
					>
						<PerformanceInsight
							device={ device }
							insight={ audits[ key ] }
							fullPageScreenshot={ fullPageScreenshot }
							isWpcom={ is_wpcom }
							hash={ hash }
							showTip={ tipAudits.includes( key ) }
						/>
					</PanelBody>
				) ) }
			</Panel>
		</Stack>
	);
}
