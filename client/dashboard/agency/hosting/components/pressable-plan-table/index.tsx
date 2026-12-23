import { formatCurrency, formatNumberCompact } from '@automattic/number-formatters';
import { RadioControl, __experimentalText as Text } from '@wordpress/components';
import { useEvent } from '@wordpress/compose';
import { __, sprintf } from '@wordpress/i18n';
import { Badge, Stack } from '@wordpress/ui';
import { useMemo } from 'react';
import { DataViews } from '../../../../components/dataviews';
import { getPressablePlanName } from '../../../pressable/utils/plans';
import type { PressablePlan } from '../../../pressable/utils/plans';
import type { AgencyProduct } from '@automattic/api-core';
import type { Field, ViewTable } from '@wordpress/dataviews';

export const CUSTOM_PLAN_OPTION = 'custom';

export interface PlanRow {
	product: AgencyProduct;
	plan: PressablePlan;
}

interface TableRow {
	value: string;
	name: string;
	installs: string;
	visits: string;
	storage: string;
	workers: string;
	isSelected: boolean;
	isCurrent: boolean;
}

interface PressablePlanTableProps {
	rows: PlanRow[];
	/** Adds a last row for a plan sized by Pressable, past the largest one. */
	withCustom: boolean;
	/** The selected plan's slug, or `CUSTOM_PLAN_OPTION`. */
	selected: string;
	/** The plan the agency owns, which stays listed but can't be picked again. */
	currentSlug?: string;
	isPremium: boolean;
	onSelect: ( value: string ) => void;
}

const VIEW: ViewTable = {
	type: 'table',
	page: 1,
	titleField: 'name',
	fields: [ 'installs', 'visits', 'storage', 'workers' ],
	layout: {
		enableMoving: false,
		styles: {
			installs: { align: 'end' },
			visits: { align: 'end' },
			storage: { align: 'end' },
			workers: { align: 'end' },
		},
	},
};

export default function PressablePlanTable( {
	rows,
	withCustom,
	selected,
	currentSlug,
	isPremium,
	onSelect,
}: PressablePlanTableProps ) {
	const data: TableRow[] = [
		...rows.map( ( { product, plan } ) => ( {
			value: plan.slug,
			name: getPressablePlanName( product.name ),
			installs: String( plan.install ),
			visits: formatNumberCompact( plan.visits ),
			storage: sprintf(
				/* translators: %d is the size of storage in GB. */
				__( '%dGB' ),
				plan.storage
			),
			workers: String( plan.worker ),
			isSelected: plan.slug === selected,
			isCurrent: plan.slug === currentSlug,
		} ) ),
		...( withCustom
			? [
					{
						value: CUSTOM_PLAN_OPTION,
						name: __( 'Custom' ),
						// Every Premium plan is one site; a custom pooled plan is past 500.
						installs: isPremium ? '1' : __( '500+' ),
						visits: __( '10M+' ),
						storage: __( 'Custom' ),
						workers: __( 'Custom' ),
						isSelected: selected === CUSTOM_PLAN_OPTION,
						isCurrent: false,
					},
				]
			: [] ),
	];

	// DataViews renders each field's `render` as a component, so the fields keep one
	// identity; a new `render` would remount the radios and drop the keyboard focus.
	const handleSelect = useEvent( onSelect );
	const fields = useMemo< Field< TableRow >[] >(
		() => [
			{
				id: 'name',
				label: __( 'Plan' ),
				enableSorting: false,
				enableHiding: false,
				render: ( { item } ) => (
					<Stack gap="sm" align="center" justify="flex-start" wrap="wrap">
						<RadioControl
							className="dashboard-marketplace-hosting__plan-radio"
							label={ __( 'Plan' ) }
							hideLabelFromVision
							// One name across the rows makes them a single radio group: arrow keys
							// move between plans and screen readers count every plan.
							name="dashboard-marketplace-hosting-pressable-plan"
							selected={ item.isSelected ? item.value : '' }
							options={ [ { label: item.name, value: item.value } ] }
							disabled={ item.isCurrent }
							onChange={ handleSelect }
						/>
						{ item.isCurrent && <Badge intent="stable">{ __( 'Current plan' ) }</Badge> }
					</Stack>
				),
			},
			{ id: 'installs', label: __( 'Installs' ), enableSorting: false, enableHiding: false },
			{ id: 'visits', label: __( 'Monthly visits' ), enableSorting: false, enableHiding: false },
			{ id: 'storage', label: __( 'Storage' ), enableSorting: false, enableHiding: false },
			{ id: 'workers', label: __( 'PHP workers' ), enableSorting: false, enableHiding: false },
		],
		[ handleSelect ]
	);

	return (
		<Stack direction="column" gap="md">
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
			<Text variant="muted">
				{ isPremium
					? __(
							'Every Premium plan is one site on dedicated resources, with 512MB for each PHP worker, geo-redundant HA cloud, enterprise-level caching, and hourly and daily backups.'
						)
					: sprintf(
							/* translators: %1$s is the charge per GB of storage, %2$s the charge per %3$s visits. */
							__(
								'Every plan shares its limits across all your sites, with a staging site per install and unmetered bandwidth. Over your limits, it’s %1$s per GB of storage and %2$s per %3$s visits.'
							),
							formatCurrency( 0.5, 'USD' ),
							formatCurrency( 8, 'USD' ),
							formatNumberCompact( 10000 )
						) }
			</Text>
		</Stack>
	);
}
