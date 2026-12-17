import { useQuery } from '@tanstack/react-query';
import { Dropdown } from '@wordpress/components';
import { useMemo } from 'react';
import { useDomainSearch } from '../../page/context';
import { DomainSearchControls } from '../../ui';

const POPOVER_PROPS = {
	placement: 'bottom-end',
	offset: 10,
	noArrow: false,
	inline: true,
} as const;

const NO_TLDS: string[] = [];

/**
 * The classic filter button and popover, fed by the Name Pulse TLD list less
 * any ending the page does not allow. Only endings are offered: the exact-match
 * grid is already exact.
 */
export const NamePulseFilter = () => {
	const { filter, setFilter, resetFilter, queries, config } = useDomainSearch();
	const { data = NO_TLDS, isPending } = useQuery( queries.namePulseTlds() );
	const { allowedTlds } = config;
	const tlds = useMemo(
		() => ( allowedTlds?.length ? data.filter( ( tld ) => allowedTlds.includes( tld ) ) : data ),
		[ data, allowedTlds ]
	);

	if ( ! isPending && tlds.length === 0 ) {
		return null;
	}

	return (
		<Dropdown
			className="domain-search__search-bar-filters name-pulse-filter"
			popoverProps={ POPOVER_PROPS }
			renderToggle={ ( { onToggle } ) => (
				<DomainSearchControls.FilterButton
					count={ filter.tlds.length }
					onClick={ onToggle }
					disabled={ isPending }
				/>
			) }
			renderContent={ ( { onClose } ) => (
				<DomainSearchControls.FilterPopover
					availableTlds={ tlds }
					filter={ filter }
					showExactMatchesOnly={ false }
					onClear={ () => {
						resetFilter();
						onClose();
					} }
					onApply={ ( newFilter ) => {
						setFilter( newFilter );
						onClose();
					} }
				/>
			) }
		/>
	);
};
