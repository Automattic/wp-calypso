import { filterSortAndPaginate } from '@wordpress/dataviews';
import { useTranslate } from 'i18n-calypso';
import { useMemo, useState, useEffect, useRef } from 'react';
import { initialDataViewsState } from 'calypso/a8c-for-agencies/components/items-dashboard/constants';
import ItemsDataViews from 'calypso/a8c-for-agencies/components/items-dashboard/items-dataviews';
import { DataViewsState } from 'calypso/a8c-for-agencies/components/items-dashboard/items-dataviews/interfaces';
import { SiteItem } from './wpcom-sites-table';
import type { Field } from '@wordpress/dataviews';

interface Props {
	items: SiteItem[];
	fields: Field< any >[];
}

export default function WPCOMSitesTableContent( { items, fields }: Props ) {
	const translate = useTranslate();
	const [ dataViewsState, setDataViewsState ] = useState< DataViewsState >( {
		...initialDataViewsState,
		fields: [ 'site', 'date', 'type' ],
		// Prevents DataViews from wrapping headers in a padded menu button that misaligns the select-all checkbox.
		layout: { enableMoving: false },
	} );

	const { data, paginationInfo } = useMemo( () => {
		return filterSortAndPaginate( items, dataViewsState, fields );
	}, [ items, dataViewsState, fields ] );

	const containerRef = useRef< HTMLDivElement >( null );

	useEffect( () => {
		const handleRowClick = ( event: Event ) => {
			const target = event.target as HTMLElement;

			const row = target.closest(
				'.dataviews-view-table__row, li:has(.dataviews-view-list__item)'
			);

			if ( target.tagName.toLowerCase() === 'input' || target.tagName.toLowerCase() === 'label' ) {
				return;
			}
			if ( row ) {
				const isButtonOrLink = target.closest( 'button, a' );
				if ( ! isButtonOrLink ) {
					const button = row.querySelector( '.view-details-button' ) as HTMLButtonElement;
					const checkbox = button?.getElementsByTagName( 'input' )[ 0 ];
					if ( checkbox ) {
						checkbox.click();
					}
				}
			}
		};

		// Listen on this component's own container: a query on the document would find the
		// Sites table behind the modal first.
		const container = containerRef.current;
		container?.addEventListener( 'click', handleRowClick );

		return () => container?.removeEventListener( 'click', handleRowClick );
	}, [] );

	return (
		<ItemsDataViews
			ref={ containerRef }
			data={ {
				items: data,
				fields,
				getItemId: ( item ) => `${ item.id }`,
				pagination: paginationInfo,
				searchLabel: translate( 'Search sites' ),
				actions: [],
				dataViewsState: dataViewsState,
				setDataViewsState: setDataViewsState,
				defaultLayouts: { table: {} },
			} }
		/>
	);
}
