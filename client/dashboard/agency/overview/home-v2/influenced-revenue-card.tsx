import { PieChart } from '@automattic/charts';
import '@automattic/charts/style.css';
import { formatCurrency } from '@automattic/number-formatters';
import { __, sprintf } from '@wordpress/i18n';
import { MoneyCard, MoneyRow } from './money-card';
import type { Agency } from '@automattic/api-core';

type Sources = NonNullable< Agency[ 'influenced_revenue_by_source' ] >;

// The dashboard's chart colours (Monitoring uses the same set).
const COLORS = [ '#3858E9', '#5BA300', '#F57600' ];

const formatAmount = ( value: number ) => formatCurrency( value, 'USD', { stripZeros: true } );

/**
 * This year's influenced revenue, split by where it came from. It is spend counted toward the
 * agency's tier, not money paid to it; the tier bar above already shows the distance to the
 * next tier, so this card is only the split.
 */
export default function InfluencedRevenueCard( {
	total,
	sources,
}: {
	total: number;
	sources: Sources;
} ) {
	const rows = [
		{
			id: 'woopayments',
			label: __( 'Client store sales' ),
			value: sources.woopayments,
			detail: sprintf(
				/* translators: %s is an amount of store sales, e.g. $44,000 */
				__( '%s in sales, $1 per $100' ),
				formatAmount( sources.woopayments_tpv )
			),
		},
		{ id: 'referrals', label: __( 'Referred client purchases' ), value: sources.referrals },
		{ id: 'purchases', label: __( 'Your own purchases' ), value: sources.purchases },
	]
		.filter( ( row ) => row.value > 0 )
		.sort( ( a, b ) => b.value - a.value )
		.map( ( row, index ) => ( { ...row, color: COLORS[ index % COLORS.length ] } ) );

	return (
		<MoneyCard
			title={ __( 'Influenced revenue' ) }
			period={ __( 'Jan to Dec' ) }
			total={ formatAmount( total ) }
			subtitle={ __( 'Spend through A4A that counts toward your tier.' ) }
			footnote={ __( 'Your tier is set each January from the year before.' ) }
			visual={
				<PieChart
					chartId="a4a-home-influenced-revenue"
					size={ 72 }
					thickness={ 0.4 }
					gapScale={ 0.03 }
					showLabels={ false }
					showLegend={ false }
					withTooltips={ false }
					data={ rows.map( ( row ) => ( {
						label: row.label,
						value: row.value,
						color: row.color,
					} ) ) }
				/>
			}
		>
			{ rows.map( ( row ) => (
				<MoneyRow
					key={ row.id }
					label={ row.label }
					detail={ row.detail }
					amount={ formatAmount( row.value ) }
					color={ row.color }
				/>
			) ) }
		</MoneyCard>
	);
}
