import { formatNumber } from '@automattic/number-formatters';
import { Button, Icon } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { closeSmall } from '@wordpress/icons';
import { Tooltip, Stack } from '@wordpress/ui';
import { clsx } from 'clsx';
import { Text } from '../../../../components/text';
import { PluginListRow } from '../../../types';
import type { View, Field } from '@wordpress/dataviews';

import './style.scss';

export const PluginUpdatesFilter = ( {
	siteCount,
	updatesField,
	view,
	onChangeView,
}: {
	siteCount?: number;
	updatesField: Field< PluginListRow >;
	view: View;
	onChangeView: ( newView: View ) => void;
} ) => {
	const currentFilter = view.filters?.find( ( f ) => f.field === updatesField.id );

	const toggleFilterValue = ( value: boolean ) => {
		const isCurrentlySelected = currentFilter?.value === value;
		const otherFilters = view.filters?.filter( ( f ) => f.field !== updatesField.id ) || [];

		if ( isCurrentlySelected ) {
			// Remove the filter
			onChangeView( {
				...view,
				filters: otherFilters,
			} );
		} else {
			// Add the filter
			onChangeView( {
				...view,
				filters: [
					...otherFilters,
					{
						field: updatesField.id,
						operator: 'is' as const,
						value,
					},
				],
			} );
		}
	};

	const label =
		siteCount === undefined
			? __( 'Update available' )
			: sprintf(
					// translators: %(siteCount)s is the formatted number of plugins with updates available.
					__( 'Update available (%(siteCount)s)' ),
					{ siteCount: formatNumber( siteCount ) }
				);

	return currentFilter?.value === true ? (
		<div
			className={ clsx(
				'plugin-switcher__updates-filter-wrapper',
				'dataviews-filters__summary-chip-container'
			) }
		>
			<Tooltip.Root>
				<Tooltip.Trigger
					render={
						<Stack
							gap="xs"
							align="center"
							justify="space-between"
							className="dataviews-filters__summary-chip"
							role="button"
							aria-pressed="false"
							aria-expanded="false"
							tabIndex={ 0 }
							onClick={ () => toggleFilterValue( false ) }
						>
							<Text>{ label }</Text>

							<button
								className="plugin-switcher__updates-filter-remove"
								onClick={ () => toggleFilterValue( false ) }
							>
								<Icon icon={ closeSmall } />
							</button>
						</Stack>
					}
				/>
				<Tooltip.Popup>{ __( 'Remove' ) }</Tooltip.Popup>
			</Tooltip.Root>
		</div>
	) : (
		<div className="plugin-switcher__updates-filter-wrapper">
			<Button
				className="plugin-switcher__updates-filter-btn"
				size="compact"
				onClick={ () => {
					toggleFilterValue( true );
				} }
			>
				{ label }
			</Button>
		</div>
	);
};
