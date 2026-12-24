import { AreaChart, type SeriesData } from '@automattic/charts';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useIntlLocale } from '../../../../app/locale';
import { Card, CardBody, CardHeader } from '../../../../components/card';
import { Heading } from '../../../../components/heading';
import { Text } from '../../../../components/text';
import { formatMs } from '../../utils/format';
import type { ApmSummary, ApmTimePoint } from '@automattic/api-core';

import '@automattic/charts/style.css';

const CHART_ID = 'apm-response-time-breakdown';

// Colors are the @automattic/charts palette before 4.x, which derives it from the admin color scheme.
const SERIES: Array< {
	key: keyof Omit< ApmTimePoint, 'timestamp' >;
	label: string;
	color: string;
} > = [
	{ key: 'db', label: __( 'Database' ), color: '#98C8DF' },
	{ key: 'wp_core', label: __( 'WordPress core' ), color: '#006DAB' },
	{ key: 'plugins', label: __( 'Plugins' ), color: '#A6DC80' },
	{ key: 'external', label: __( 'External' ), color: '#1F9828' },
	{ key: 'cache', label: __( 'Cache' ), color: '#FF8C8F' },
];

function toSeriesData( timeseries: ApmTimePoint[] ): SeriesData[] {
	return SERIES.map( ( { key, label, color } ) => ( {
		label,
		options: { stroke: color },
		data: timeseries.map( ( point ) => ( {
			date: new Date( point.timestamp ),
			value: point[ key ],
		} ) ),
	} ) );
}

function formatMsValue( value: number, locale: string ): string {
	return sprintf(
		/* translators: %s is a formatted number of milliseconds, e.g. 2,500 */
		__( '%s ms' ),
		Math.round( value ).toLocaleString( locale )
	);
}

function formatTooltipDate( date: Date, locale: string ): string {
	return date.toLocaleDateString( locale, {
		weekday: 'short',
		month: 'short',
		day: 'numeric',
	} );
}

function formatTooltipTime( date: Date, locale: string ): string {
	return date.toLocaleTimeString( locale, {
		hour: '2-digit',
		minute: '2-digit',
	} );
}

export default function ChartSlot( {
	timeseries,
	summary,
}: {
	timeseries: ApmTimePoint[];
	summary: ApmSummary;
} ) {
	const locale = useIntlLocale();
	const data = toSeriesData( timeseries );

	return (
		<Card>
			<CardHeader>
				<Stack gap="lg" align="flex-start" justify="space-between" wrap="wrap">
					<Stack direction="column" gap="sm" align="flex-start">
						<Heading level={ 2 } variant="heading-xl">
							{ __( 'Response time breakdown' ) }
						</Heading>
						<Text variant="heading-2xl">{ formatMs( summary.avg_response_ms ) }</Text>
						<Text tone="muted">
							{ __(
								'Average time spent across the database, WordPress core, plugins, external requests, and cache.'
							) }
						</Text>
					</Stack>
				</Stack>
			</CardHeader>
			<CardBody>
				<AreaChart
					chartId={ CHART_ID }
					height={ 320 }
					data={ data }
					stacked
					curveType="monotone"
					zoomable
					showLegend
					legend={ { interactive: true } }
					withTooltips
					renderTooltip={ ( { tooltipData, colorScale } ) => {
						const date = tooltipData?.nearestDatum?.datum?.date;
						if ( ! date ) {
							return null;
						}
						const series = Object.values( tooltipData?.datumByKey ?? {} );
						return (
							<Stack direction="column" gap="md" style={ { padding: '4px 2px', minWidth: 240 } }>
								<Stack gap="sm" align="center" justify="flex-start">
									<Text variant="heading-md">{ formatTooltipDate( date, locale ) }</Text>
									<span
										aria-hidden
										style={ {
											flex: '0 0 auto',
											width: 3,
											height: 3,
											borderRadius: '50%',
											background: 'currentColor',
											opacity: 0.4,
										} }
									/>
									<Text tone="muted">{ formatTooltipTime( date, locale ) }</Text>
								</Stack>
								<Stack direction="column" gap="xs">
									{ series.map( ( entry ) => {
										const value = ( entry.datum as { value?: number } ).value ?? 0;
										return (
											<Stack gap="md" align="center" justify="space-between" key={ entry.key }>
												<Stack gap="sm" align="center" justify="flex-start">
													<span
														aria-hidden
														style={ {
															display: 'inline-block',
															flex: '0 0 auto',
															width: 8,
															height: 8,
															borderRadius: 2,
															background: colorScale ? colorScale( entry.key ) : 'currentColor',
														} }
													/>
													<Text style={ { whiteSpace: 'nowrap' } }>{ entry.key }</Text>
												</Stack>
												<Text variant="heading-md" style={ { whiteSpace: 'nowrap' } }>
													{ formatMsValue( value, locale ) }
												</Text>
											</Stack>
										);
									} ) }
								</Stack>
							</Stack>
						);
					} }
					options={ {
						axis: {
							y: { tickFormat: ( value ) => formatMsValue( value as number, locale ) },
						},
					} }
				/>
			</CardBody>
		</Card>
	);
}
