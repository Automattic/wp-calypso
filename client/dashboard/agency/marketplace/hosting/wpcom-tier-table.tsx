import { formatCurrency } from '@automattic/number-formatters';
import { RadioControl, __experimentalText as Text } from '@wordpress/components';
import { useEvent } from '@wordpress/compose';
import { __, _n, sprintf } from '@wordpress/i18n';
import { useMemo } from 'react';
import { DataViews } from '../../../components/dataviews';
import type { WpcomTierPrice } from '../products/lib/product-pricing';
import type { TermPricing } from '../use-term-pricing';
import type { Field, ViewTable } from '@wordpress/dataviews';

export interface WpcomTierRange {
	/** The first site count of the range; picking the row selects it. */
	units: number;
	/** The last site count of the range; the top range has none. */
	lastUnits?: number;
	pricePerUnit: number;
	regularPricePerUnit: number;
	discountPercentage: number;
}

/** Groups the price ladder into rows of consecutive site counts at the same price. */
export function getWpcomTierRanges( tiers: WpcomTierPrice[] ): WpcomTierRange[] {
	const ranges: WpcomTierRange[] = [];
	[ ...tiers ]
		.sort( ( a, b ) => a.units - b.units )
		.forEach( ( tier ) => {
			const current = ranges[ ranges.length - 1 ];
			if (
				current &&
				current.pricePerUnit === tier.pricePerUnit &&
				current.regularPricePerUnit === tier.regularPricePerUnit
			) {
				return;
			}
			if ( current ) {
				current.lastUnits = tier.units - 1;
			}
			ranges.push( {
				units: tier.units,
				pricePerUnit: tier.pricePerUnit,
				regularPricePerUnit: tier.regularPricePerUnit,
				discountPercentage: tier.discountPercentage,
			} );
		} );
	return ranges;
}

function getRangeLabel( range: WpcomTierRange ) {
	if ( range.lastUnits === undefined ) {
		return sprintf(
			/* translators: %d is the number of sites. */
			__( '%d or more sites' ),
			range.units
		);
	}
	if ( range.lastUnits === range.units ) {
		return sprintf(
			/* translators: %d is the number of sites. */
			_n( '%d site', '%d sites', range.units ),
			range.units
		);
	}
	return sprintf(
		/* translators: %1$d and %2$d are the first and last site count of a range, e.g. 5–6 sites. */
		__( '%1$d–%2$d sites' ),
		range.units,
		range.lastUnits
	);
}

interface TableRow {
	value: string;
	sites: string;
	price: string;
	/** The price without the promotion, when one applies. */
	regularPrice?: string;
	discountPercentage: number;
	isSelected: boolean;
}

interface WpcomTierTableProps {
	ranges: WpcomTierRange[];
	/** The first site count of the selected range. */
	selectedUnits?: number;
	currency: string;
	term: TermPricing;
	onSelect: ( units: number ) => void;
}

const VIEW: ViewTable = {
	type: 'table',
	page: 1,
	titleField: 'sites',
	fields: [ 'price', 'savings' ],
	layout: {
		enableMoving: false,
		styles: {
			price: { align: 'end' },
			savings: { align: 'end' },
		},
	},
};

export default function WpcomTierTable( {
	ranges,
	selectedUnits,
	currency,
	term,
	onSelect,
}: WpcomTierTableProps ) {
	// Per-site prices read per month, whatever the billing term.
	const formatMonthlyPrice = ( amount: number ) =>
		sprintf(
			/* translators: %s is a price per site, e.g. $25.00. */
			__( '%s/month' ),
			formatCurrency( term === 'yearly' ? amount / 12 : amount, currency )
		);
	const data: TableRow[] = ranges.map( ( range ) => ( {
		value: String( range.units ),
		sites: getRangeLabel( range ),
		price: formatMonthlyPrice( range.pricePerUnit ),
		regularPrice:
			range.pricePerUnit < range.regularPricePerUnit
				? formatMonthlyPrice( range.regularPricePerUnit )
				: undefined,
		discountPercentage: range.discountPercentage,
		isSelected: range.units === selectedUnits,
	} ) );
	// DataViews renders each field's `render` as a component, so the fields keep one
	// identity; a new `render` would remount the radios and drop the keyboard focus.
	const handleSelect = useEvent( ( value: string ) => onSelect( Number( value ) ) );
	const fields = useMemo< Field< TableRow >[] >(
		() => [
			{
				id: 'sites',
				label: __( 'Sites' ),
				enableSorting: false,
				enableHiding: false,
				render: ( { item } ) => (
					<RadioControl
						label={ __( 'Sites' ) }
						hideLabelFromVision
						// One name across the rows makes them a single radio group: arrow keys
						// move between tiers and screen readers count every tier.
						name="dashboard-marketplace-hosting-wpcom-tier"
						selected={ item.isSelected ? item.value : '' }
						options={ [ { label: item.sites, value: item.value } ] }
						onChange={ handleSelect }
					/>
				),
			},
			{
				id: 'price',
				label: __( 'Price per site' ),
				enableSorting: false,
				enableHiding: false,
				render: ( { item } ) => (
					<Text>
						<span>{ item.price }</span>
						{ item.regularPrice && (
							<span>
								{ ' ' }
								<s>{ item.regularPrice }</s>
							</span>
						) }
					</Text>
				),
			},
			{
				id: 'savings',
				label: __( 'Savings' ),
				enableSorting: false,
				enableHiding: false,
				render: ( { item } ) => (
					<Text className="dashboard-marketplace-hosting__tier-discount">
						{ item.discountPercentage > 0
							? sprintf(
									/* translators: %d is the discount percentage. */
									__( '%d%% off' ),
									item.discountPercentage
								)
							: '' }
					</Text>
				),
			},
		],
		[ handleSelect ]
	);

	return (
		<DataViews< TableRow >
			data={ data }
			fields={ fields }
			view={ VIEW }
			onChangeView={ () => {} }
			defaultLayouts={ { table: {} } }
			paginationInfo={ { totalItems: data.length, totalPages: 1 } }
			getItemId={ ( item ) => item.value }
		>
			<DataViews.Layout />
		</DataViews>
	);
}
