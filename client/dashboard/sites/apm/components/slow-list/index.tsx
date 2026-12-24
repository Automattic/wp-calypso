import {
	__experimentalToggleGroupControl as ToggleGroupControl,
	__experimentalToggleGroupControlOption as ToggleGroupControlOption,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useState } from 'react';
import { Card, CardBody, CardHeader } from '../../../../components/card';
import { Heading } from '../../../../components/heading';
import { Text } from '../../../../components/text';
import { formatMs } from '../../utils/format';
import BarList from '../bar-list';

export interface SlowListItem {
	id: string;
	label: string;
	avg_ms: number;
	max_ms: number;
	href?: string;
}

export type SlowListMetric = 'avg' | 'max';

function headlineFor( items: SlowListItem[], metric: SlowListMetric ): number {
	if ( ! items.length ) {
		return 0;
	}
	if ( metric === 'avg' ) {
		const total = items.reduce( ( sum, item ) => sum + item.avg_ms, 0 );
		return Math.round( total / items.length );
	}
	return items.reduce( ( max, item ) => Math.max( max, item.max_ms ), 0 );
}

export default function SlowList( {
	title,
	avgDescription,
	maxDescription,
	items,
	defaultMetric = 'max',
}: {
	title: string;
	avgDescription: string;
	maxDescription: string;
	items: SlowListItem[];
	defaultMetric?: SlowListMetric;
} ) {
	const [ metric, setMetric ] = useState< SlowListMetric >( defaultMetric );

	const sorted = [ ...items ].sort( ( a, b ) =>
		metric === 'avg' ? b.avg_ms - a.avg_ms : b.max_ms - a.max_ms
	);
	const rows = sorted.map( ( item ) => ( {
		id: item.id,
		label: item.label,
		value: metric === 'avg' ? item.avg_ms : item.max_ms,
		href: item.href,
	} ) );
	const headline = headlineFor( items, metric );
	const description = metric === 'avg' ? avgDescription : maxDescription;

	return (
		<Card>
			<CardHeader>
				<Stack gap="lg" align="flex-start" justify="space-between" wrap="wrap">
					<Stack direction="column" gap="sm" align="flex-start">
						<Heading level={ 2 } variant="heading-xl">
							{ title }
						</Heading>
						<Text variant="heading-2xl">{ formatMs( headline ) }</Text>
						<Text tone="muted">{ description }</Text>
					</Stack>
					<ToggleGroupControl
						value={ metric }
						isBlock
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						onChange={ ( value ) => setMetric( ( value as SlowListMetric ) ?? defaultMetric ) }
						label={ __( 'Duration metric' ) }
						hideLabelFromVision
					>
						<ToggleGroupControlOption value="avg" label={ __( 'Avg' ) } />
						<ToggleGroupControlOption value="max" label={ __( 'Max' ) } />
					</ToggleGroupControl>
				</Stack>
			</CardHeader>
			<CardBody>
				<BarList rows={ rows } valueFormatter={ formatMs } />
			</CardBody>
		</Card>
	);
}
