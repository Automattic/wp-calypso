import { siteScanHistoryQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { useSearch } from '@tanstack/react-router';
import { filterSortAndPaginate } from '@wordpress/dataviews';
import { __, sprintf } from '@wordpress/i18n';
import { usePersistentView } from '../../../../app/hooks/use-persistent-view';
import { PerformanceTrackerStop } from '../../../../app/performance-tracking';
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

	const NoArchivedThreatsFound = () => {
		let title: string = __( 'No history yet' );
		let description: string = __( 'So far, there are no archived threats on your site.' );

		if ( view.search || view.filters ) {
			title = __( 'No history found' );

			if ( view.search ) {
				description = sprintf(
					/** translators: %s: search query string */
					__( 'Your search for “%s” did not return any results.' ),
					view.search
				);
			}

			if ( view.filters ) {
				description = __( 'No archived threats found for the selected filters.' );
			}
		}

		return <DataViewsEmptyStateLayout isBorderless title={ title } description={ description } />;
	};

	return (
		<>
			{ ! isLoading && <PerformanceTrackerStop /> }
			<DataViews< Threat >
				actions={ actions }
				data={ filteredData }
				defaultLayouts={ { table: {} } }
				empty={ <NoArchivedThreatsFound /> }
				fields={ fields }
				getItemId={ ( item ) => item.id.toString() }
				isLoading={ isLoading }
				onChangeView={ updateView }
				onReset={ resetView }
				paginationInfo={ paginationInfo }
				searchLabel={ __( 'Search' ) }
				view={ view }
			/>
		</>
	);
}
