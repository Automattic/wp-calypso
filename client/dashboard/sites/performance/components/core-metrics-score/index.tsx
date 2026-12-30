import { Metrics } from '@automattic/api-core';
import { Text } from '../../../../components/text';
import { getColorForStatus, getDisplayValue, Valuation } from '../../utils';

type MetricScoreVariant = 'heading-lg' | 'heading-xl' | 'heading-2xl';

const getValueText = ( {
	metric,
	status,
	value,
	variant,
}: {
	metric: Metrics;
	status: Valuation;
	value: number;
	variant: MetricScoreVariant;
} ) => (
	<Text variant={ variant } style={ { color: getColorForStatus( status ), textAlign: 'end' } }>
		{ getDisplayValue( metric, value ) }
	</Text>
);

export function MetricScore( {
	metric,
	status,
	variant = 'heading-xl',
	value,
}: {
	metric: Metrics;
	status: Valuation;
	variant?: MetricScoreVariant;
	value: number;
} ) {
	return getValueText( { metric, status, value, variant } );
}
