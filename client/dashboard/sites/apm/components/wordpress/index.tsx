import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { Card, CardBody, CardHeader } from '../../../../components/card';
import { Heading } from '../../../../components/heading';
import { Text } from '../../../../components/text';
import {
	type MergedAggregate,
	type MergedHook,
	type MergedPlugin,
	type MergedTemplate,
} from '../../utils/aggregate';
import { formatMs } from '../../utils/format';
import BarList, { type BarListRow } from '../bar-list';

function Section( {
	title,
	description,
	rows,
}: {
	title: string;
	description: string;
	rows: BarListRow[];
} ) {
	return (
		<Card>
			<CardHeader>
				<Stack gap="lg" align="flex-start" justify="space-between" wrap="wrap">
					<Stack direction="column" gap="sm" align="flex-start">
						<Heading level={ 2 } variant="heading-xl">
							{ title }
						</Heading>
						<Text tone="muted">{ description }</Text>
					</Stack>
				</Stack>
			</CardHeader>
			<CardBody>
				<BarList rows={ rows } valueFormatter={ formatMs } />
			</CardBody>
		</Card>
	);
}

function pluginsToRows( plugins: MergedPlugin[] ): BarListRow[] {
	return plugins.map( ( plugin ) => ( {
		id: plugin.id,
		label: plugin.name,
		value: plugin.self_sum_ms,
	} ) );
}

function hooksToRows( hooks: MergedHook[] ): BarListRow[] {
	return hooks.map( ( hook ) => ( {
		id: hook.id,
		label: hook.action,
		value: hook.total_sum_ms,
	} ) );
}

function templatesToRows( templates: MergedTemplate[] ): BarListRow[] {
	return templates.map( ( template ) => ( {
		id: template.id,
		label: template.name,
		value: template.total_sum_ms,
	} ) );
}

export default function WordPress( { merged }: { merged: MergedAggregate } ) {
	const pluginRows = pluginsToRows( merged.slowest.plugins );
	const hookRows = hooksToRows( merged.slowest.hooks );
	const templateRows = templatesToRows( merged.slowest.templates );

	return (
		<Stack direction="column" gap="xl">
			<Section
				title={ __( 'Plugins' ) }
				description={ __(
					'Time consumed by each active plugin across requests in the selected period.'
				) }
				rows={ pluginRows }
			/>
			<Section
				title={ __( 'Hooks' ) }
				description={ __(
					'Time spent in the slowest action and filter hooks fired across requests in the selected period.'
				) }
				rows={ hookRows }
			/>
			<Section
				title={ __( 'Templates' ) }
				description={ __(
					'Time spent rendering each theme template across requests in the selected period.'
				) }
				rows={ templateRows }
			/>
		</Stack>
	);
}
