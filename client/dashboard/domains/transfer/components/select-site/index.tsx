import { sitesQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import {
	SearchControl,
	__experimentalVStack as VStack,
	__experimentalHStack as HStack,
} from '@wordpress/components';
import { DataViews } from '@wordpress/dataviews';
import { __ } from '@wordpress/i18n';
import { useMemo, useState, useCallback, useRef } from 'react';
import SiteIcon from '../../../../components/site-icon';
import { titleFieldTextOverflowStyles } from '../../../../components/site-name';
import { canManageSite } from '../../../../utils/site-permissions';
import { getSiteDisplayUrl } from '../../../../utils/site-url';
import type { Site } from '@automattic/api-core';
import type { View } from '@wordpress/dataviews';
import './style.scss';

interface SelectSiteProps {
	attachedSiteId?: number;
	/**
	 * Narrows the sites offered beyond those the user can manage.
	 */
	filter?: ( site: Site ) => boolean;
	onSiteSelect: ( site: Site ) => void;
}

export function SelectSite( { attachedSiteId, filter, onSiteSelect }: SelectSiteProps ) {
	const { data: allSites = [], isLoading } = useQuery( sitesQuery() );
	const sites = useMemo(
		() =>
			allSites.filter(
				( site ) =>
					canManageSite( site ) && site.ID !== attachedSiteId && ( ! filter || filter( site ) )
			),
		[ allSites, attachedSiteId, filter ]
	);
	const searchInputRef = useRef< HTMLInputElement >( null );

	const perPage = 10;
	const [ view, setView ] = useState< View >( {
		type: 'list',
		page: 1,
		perPage,
		search: '',
		fields: [ 'URL' ],
		titleField: 'name',
		mediaField: 'icon',
	} );

	const [ selection, setSelection ] = useState< string[] >( [] );

	// Handle selection changes
	const handleSelectionChange = useCallback(
		( newSelection: string[] ) => {
			setSelection( newSelection );

			// Get selected site object
			const selectedSite = sites.find( ( site ) =>
				newSelection.includes( site.ID?.toString() ?? '' )
			);

			if ( selectedSite ) {
				onSiteSelect( selectedSite );
			}
		},
		[ sites, onSiteSelect ]
	);

	const fields = [
		{
			id: 'icon',
			render: ( { item }: { item: Site } ) => <SiteIcon site={ item } />,
		},
		{
			id: 'name',
			label: __( 'Site name' ),
			render: ( { item }: { item: Site } ) => item.name,
		},
		{
			id: 'URL',
			label: 'URL',
			getValue: ( { item }: { item: Site } ) => getSiteDisplayUrl( item ),
			// Keep a long address on one line, ending in an ellipsis.
			render: ( { item }: { item: Site } ) => (
				<span style={ titleFieldTextOverflowStyles }>{ getSiteDisplayUrl( item ) }</span>
			),
		},
	];

	// Apply the search filter. All sites are already loaded client-side, so
	// paging just slices this in-memory list.
	const filteredSites = useMemo( () => {
		if ( ! view.search ) {
			return sites;
		}
		const searchTerm = view.search.toLowerCase();
		return sites.filter(
			( site ) =>
				site.name?.toLowerCase().includes( searchTerm ) ||
				getSiteDisplayUrl( site ).toLowerCase().includes( searchTerm )
		);
	}, [ sites, view.search ] );

	const page = view.page ?? 1;
	const displayedData = useMemo(
		() => filteredSites.slice( ( page - 1 ) * perPage, page * perPage ),
		[ filteredSites, page, perPage ]
	);

	const paginationInfo = {
		totalItems: filteredSites.length,
		totalPages: Math.ceil( filteredSites.length / perPage ) || 1,
	};

	const getEmptyStateMessage = () => {
		if ( isLoading ) {
			return __( 'Loading sites…' );
		}
		if ( view.search ) {
			return __( 'No sites found' );
		}
		return __( 'No sites' );
	};

	return (
		<div className="domain-transfer-select-site">
			<VStack spacing={ 4 }>
				<HStack>
					<SearchControl
						__nextHasNoMarginBottom
						ref={ searchInputRef }
						size="compact"
						value={ view.search }
						onChange={ ( search ) => {
							// Go back to the first page of the new result set.
							setView( { ...view, search, page: 1 } );
							setSelection( [] );
							// Keep focus on search input after filtering
							setTimeout( () => searchInputRef.current?.focus(), 0 );
						} }
					/>
				</HStack>
				<DataViews
					data={ displayedData }
					fields={ fields }
					view={ view }
					paginationInfo={ paginationInfo }
					getItemId={ ( site: Site ) => site.ID.toString() }
					defaultLayouts={ { list: {} } }
					onChangeView={ ( newView ) => {
						// A site picked and then cancelled should not stay highlighted on another page.
						if ( newView.page !== view.page ) {
							setSelection( [] );
						}
						setView( newView );
					} }
					selection={ selection }
					onChangeSelection={ handleSelectionChange }
					empty={ <p>{ getEmptyStateMessage() }</p> }
				>
					<DataViews.Layout />
					<DataViews.Footer />
				</DataViews>
			</VStack>
		</div>
	);
}
