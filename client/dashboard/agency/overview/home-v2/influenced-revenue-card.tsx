import { PieChart } from '@automattic/charts';
import '@automattic/charts/style.css';
import { formatCurrency } from '@automattic/number-formatters';
import { __, sprintf } from '@wordpress/i18n';
import { TARGET_INFLUENCED_REVENUE } from '../../tiers/constants';
import getCurrentAgencyTier from '../../tiers/get-current-agency-tier';
import { getNextTier } from '../../tiers/influenced-revenue';
import { getGrowTowardItems } from '../growth-card';
import { MoneyCard, MoneyRow } from './money-card';
import type { Links } from './grow-card';
import type { AgencyTierType, RecordTracksEvent } from '../../tiers/types';
import type { Agency } from '@automattic/api-core';

type Sources = NonNullable< Agency[ 'influenced_revenue_by_source' ] >;
type SourceId = 'referrals' | 'purchases' | 'woopayments';

// The dashboard's chart colours (Monitoring uses the same set), one per source, always the same.
const SOURCE_COLORS: Record< SourceId, string > = {
	referrals: '#3858E9',
	purchases: '#5BA300',
	woopayments: '#F57600',
};

// Each source of influenced revenue is also a way to grow it: its row opens that page.
const SOURCE_FOR_ITEM: Record< string, SourceId > = {
	'refer-products-hosting': 'referrals',
	'purchase-products-hosting': 'purchases',
	'set-up-woopayments': 'woopayments',
};

const formatAmount = ( value: number ) => formatCurrency( value, 'USD', { stripZeros: true } );

/**
 * This year's influenced revenue and the way to the next tier, on one clock: the year's total,
 * how much more the next tier takes, and one row per source with what it has counted so far.
 * Each row opens the page that grows it. Rows keep the same order for everyone.
 */
export default function InfluencedRevenueCard( {
	total,
	sources,
	tierId,
	capabilities,
	links,
	recordTracksEvent,
}: {
	total: number;
	sources?: Sources;
	tierId?: AgencyTierType;
	capabilities?: string[];
	hasPartnerDirectoryListing?: boolean;
	links: Links;
	recordTracksEvent?: RecordTracksEvent;
} ) {
	const tier = getCurrentAgencyTier( tierId );
	const nextTier = tier ? getNextTier( tier ) : undefined;
	const target = nextTier ? TARGET_INFLUENCED_REVENUE[ nextTier.id ] : undefined;
	const remaining = target !== undefined ? Math.max( target - total, 0 ) : undefined;

	// The three sources are the same at every tier, Premier included, minus what this user can't open.
	const canActOn = ( required?: string | string[] ) =>
		! required ||
		! capabilities ||
		( Array.isArray( required ) ? required : [ required ] ).some( ( capability ) =>
			capabilities.includes( capability )
		);
	const rows = getGrowTowardItems( links )
		.filter( ( item ) => canActOn( item.requiredCapability ) )
		.flatMap( ( item ) => {
			const source = SOURCE_FOR_ITEM[ item.id ];
			if ( ! source ) {
				return [];
			}
			const value = sources?.[ source ];
			const hasStoreSales = source === 'woopayments' && !! sources?.woopayments_tpv;
			const labels: Record< SourceId, string > = {
				referrals: __( 'Referred client purchases' ),
				purchases: __( 'Your own purchases' ),
				woopayments: __( 'Client store sales' ),
			};
			return [
				{
					item,
					source,
					label: labels[ source ],
					value,
					detail: hasStoreSales
						? sprintf(
								/* translators: %s is an amount of store sales, e.g. $44,000 */
								__( '%s in sales, $1 per $100' ),
								formatAmount( sources?.woopayments_tpv ?? 0 )
							)
						: item.description,
				},
			];
		} );
	const chartRows = rows.filter( ( row ) => ( row.value ?? 0 ) > 0 );

	return (
		<MoneyCard
			title={ __( 'Influenced revenue' ) }
			period={ __( 'Jan to Dec' ) }
			total={ formatAmount( total ) }
			subtitle={
				remaining && nextTier
					? sprintf(
							/* translators: 1: amount still needed, e.g. $565; 2: tier name, e.g. Agency Partner */
							__( '%1$s more by Dec 31 to reach %2$s. Every source below counts.' ),
							formatAmount( remaining ),
							nextTier.name
						)
					: __( 'Spend that counts toward your tier.' )
			}
			footnote={ __( 'Your tier is set each January from the year before.' ) }
			visual={
				chartRows.length > 0 && (
					<PieChart
						chartId="a4a-home-influenced-revenue"
						size={ 72 }
						thickness={ 0.4 }
						gapScale={ 0.03 }
						showLabels={ false }
						showLegend={ false }
						withTooltips={ false }
						data={ chartRows.map( ( row ) => ( {
							label: row.label,
							value: row.value ?? 0,
							color: SOURCE_COLORS[ row.source ],
						} ) ) }
					/>
				)
			}
		>
			{ rows.map( ( row ) => (
				<MoneyRow
					key={ row.item.id }
					label={ row.label }
					detail={ row.detail }
					amount={ sources ? formatAmount( row.value ?? 0 ) : undefined }
					color={ sources ? SOURCE_COLORS[ row.source ] : undefined }
					to={ row.item.isExternal ? undefined : row.item.href }
					href={ row.item.isExternal ? row.item.href : undefined }
					onClick={ () =>
						recordTracksEvent?.( 'calypso_a4a_overview_growth_action_click', {
							action_id: row.item.id,
							agency_tier: tier?.id,
						} )
					}
				/>
			) ) }
		</MoneyCard>
	);
}
