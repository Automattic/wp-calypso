import { sitesQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { __experimentalHStack as HStack } from '@wordpress/components';
import { DataViews, filterSortAndPaginate } from '@wordpress/dataviews';
import { __ } from '@wordpress/i18n';
import { useMemo, useState, useCallback } from 'react';
import { DataViewsCard } from '../../../../components/dataviews';
import SiteIcon from '../../../../components/site-icon';
import { titleFieldTextOverflowStyles } from '../../../../components/site-name';
import { canManageSite } from '../../../../utils/site-permissions';
import { getSiteDisplayUrl } from '../../../../utils/site-url';
import type { Site } from '@automattic/api-core';
import type { Field, View } from '@wordpress/dataviews';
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

	const [ view, setView ] = useState< View >( {
		type: 'list',
		page: 1,
		perPage: 10,
		search: '',
		sort: { field: 'name', direction: 'asc' },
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

	const fields: Field< Site >[] = useMemo(
		() => [
			{
				id: 'icon',
				render: ( { item } ) => <SiteIcon site={ item } />,
				enableSorting: false,
			},
			{
				id: 'name',
				label: __( 'Site name' ),
				getValue: ( { item } ) => item.name ?? '',
				enableGlobalSearch: true,
			},
			{
				id: 'URL',
				label: 'URL',
				getValue: ( { item } ) => getSiteDisplayUrl( item ),
				enableGlobalSearch: true,
				// Keep a long address on one line, ending in an ellipsis.
				render: ( { item } ) => (
					<span style={ titleFieldTextOverflowStyles }>{ getSiteDisplayUrl( item ) }</span>
				),
			},
		],
		[]
	);

	const { data, paginationInfo } = useMemo(
		() => filterSortAndPaginate( sites, view, fields ),
		[ sites, view, fields ]
	);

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
		<DataViewsCard className="domain-transfer-select-site">
			<DataViews
				data={ data }
				fields={ fields }
				view={ view }
				paginationInfo={ paginationInfo }
				getItemId={ ( site: Site ) => site.ID.toString() }
				defaultLayouts={ { list: {} } }
				onChangeView={ ( newView ) => {
					// A site picked and then cancelled should not stay highlighted on another page.
					if ( newView.page !== view.page || newView.search !== view.search ) {
						setSelection( [] );
					}
					setView( newView );
				} }
				selection={ selection }
				onChangeSelection={ handleSelectionChange }
				empty={ <p>{ getEmptyStateMessage() }</p> }
			>
				<HStack className="dataviews__view-actions" alignment="top" justify="flex-start">
					<DataViews.Search />
				</HStack>
				<DataViews.Layout />
				<DataViews.Footer />
			</DataViews>
		</DataViewsCard>
	);
}
