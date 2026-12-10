import { siteScanHistoryQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { useSearch } from '@tanstack/react-router';
import { filterSortAndPaginate } from '@wordpress/dataviews';
import { __ } from '@wordpress/i18n';
import { usePersistentView } from '../../../../app/hooks/use-persistent-view';
import { PerformanceTrackerStop } from '../../../../app/performance-tracking';
import { Card, CardBody } from '../../../../components/card';
import { DataViews } from '../../../../components/dataviews';
import { DataViewsEmptyStateLayout } from '../../../../components/dataviews-empty-state-layout';
import { getActions } from '../../dataviews/scan-history-actions';
import { getFields } from '../../dataviews/scan-history-fields';
import type { Threat, Site } from '@automattic/api-core';
import type { View } from '@wordpress/dataviews';

interface ScanHistoryDataViewsProps {
	site: Site;
	timezoneString?: string;
	gmtOffset?: number;
}

const defaultView: View = {
	type: 'table',
	fields: [ 'status', 'fixed_on', 'threat', 'severity' ],
	perPage: 10,
	sort: {
		field: 'fixed_on',
		direction: 'desc',
	},
	layout: {
		density: 'balanced',
		styles: {
			status: {
				maxWidth: '100px',
			},
			threat: {
				minWidth: '500px',
			},
			fixed_on: {
				maxWidth: '175px',
				minWidth: '160px',
			},
		},
	},
	showLevels: false,
};

export function ScanHistoryDataViews( {
	site,
	timezoneString,
	gmtOffset,
}: ScanHistoryDataViewsProps ) {
	const { data: scanHistory, isLoading } = useQuery( siteScanHistoryQuery( site.ID ) );
	const threats = scanHistory?.threats || [];

	const searchParams = useSearch( { strict: false } );
	const { view, updateView, resetView } = usePersistentView( {
		slug: 'site-scan-history',
		defaultView,
		queryParams: searchParams,
	} );
	const fields = getFields( timezoneString, gmtOffset );
	const actions = getActions( site );
	const { data: filteredData, paginationInfo } = filterSortAndPaginate( threats, view, fields );

	const hasFilters = ( view.filters?.length ?? 0 ) > 0;
	const hasLoaded = scanHistory !== undefined;

	if ( hasLoaded && threats.length === 0 && ! view.search && ! hasFilters ) {
		return (
			<>
				<PerformanceTrackerStop />
				<DataViewsEmptyStateLayout
					title={ __( 'No history yet' ) }
					description={ __( 'Fixed and ignored threats will appear here.' ) }
				/>
			</>
		);
	}

	return (
		<Card>
			<CardBody>
				{ ! isLoading && <PerformanceTrackerStop /> }
				<DataViews< Threat >
					actions={ actions }
					data={ filteredData }
					defaultLayouts={ { table: {} } }
					empty={
						hasLoaded && ( view.search || hasFilters ) ? (
							<DataViewsEmptyStateLayout
								isBorderless
								title={
									view.search
										? __( 'No threats match your search' )
										: __( 'No threats match your filters' )
								}
								description={
									view.search
										? __( 'Try a different search term.' )
										: __( 'Try different filters, or reset them.' )
								}
							/>
						) : undefined
					}
					fields={ fields }
					getItemId={ ( item ) => item.id.toString() }
					isLoading={ isLoading }
					onChangeView={ updateView }
					onReset={ resetView }
					paginationInfo={ paginationInfo }
					searchLabel={ __( 'Search' ) }
					view={ view }
				/>
			</CardBody>
		</Card>
	);
}
