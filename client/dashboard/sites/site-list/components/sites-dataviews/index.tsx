import { __, _x } from '@wordpress/i18n';
import { useAnalytics } from '../../../../app/analytics';
import { PerformanceTrackerStop } from '../../../../app/performance-tracking';
import { DataViews } from '../../../../components/dataviews';
import { DataViewsCard } from '../../../../components/dataviews-card';
import { DATAVIEWS_FIT_COLUMNS_CLASS_NAME } from '../../../../components/dataviews/dataviews-fit-columns';
import { GuidedTourContextProvider, GuidedTourStep } from '../../../../components/guided-tour';
import { SiteLink } from '../../../../components/site-link';
import { DEFAULT_LAYOUTS, DEFAULT_CONFIG } from '../../dataviews/views';
import type { Site } from '@automattic/api-core';
import type { Action, Field, View } from '@wordpress/dataviews';
import type { ComponentProps, ReactNode } from 'react';

export function SitesDataViews( {
	view,
	sites,
	fields,
	actions,
	isLoading,
	empty,
	paginationInfo,
	onChangeView,
	onReset,
}: {
	view: View;
	sites: Site[];
	fields: Field< Site >[];
	actions?: Action< Site >[];
	isLoading: boolean;
	empty: ReactNode;
	paginationInfo: ComponentProps< typeof DataViews< Site > >[ 'paginationInfo' ];
	onChangeView: ( view: View ) => void;
	onReset?: () => void;
} ) {
	const { recordTracksEvent } = useAnalytics();

	return (
		<>
			{ ! isLoading && <PerformanceTrackerStop /> }
			<DataViewsCard className={ DATAVIEWS_FIT_COLUMNS_CLASS_NAME }>
				<DataViews< Site >
					getItemId={ ( item ) => item.ID.toString() }
					data={ sites }
					fields={ fields }
					actions={ actions }
					view={ view }
					isLoading={ isLoading }
					onChangeView={ onChangeView }
					onReset={ onReset }
					defaultLayouts={ DEFAULT_LAYOUTS }
					paginationInfo={ paginationInfo }
					config={ DEFAULT_CONFIG }
					empty={ empty }
					renderItemLink={ ( { item, ...props } ) => (
						<SiteLink
							{ ...props }
							site={ item }
							expanded={ view.type === 'grid' }
							onClick={ () =>
								recordTracksEvent( 'calypso_dashboard_sites_item_click', {
									site_id: item.ID,
									is_staging_site: item.is_wpcom_staging_site,
								} )
							}
						/>
					) }
				/>
			</DataViewsCard>
			<GuidedTourContextProvider
				tourId="hosting-dashboard-tours-sites"
				isSkippable
				guidedTours={ [
					{
						id: 'hosting-dashboard-tours-sites-switch-layouts',
						title: __( 'Switch layouts' ),
						description: __(
							'Choose between a visual grid view and a more compact table view of your sites.'
						),
					},
					{
						id: 'hosting-dashboard-tours-sites-appearance-options',
						title: __( 'Appearance options' ),
						description: __(
							'Choose which site properties you see as well as sorting, density, and the number of sites displayed on each page.'
						),
					},
				] }
			>
				<GuidedTourStep
					id="hosting-dashboard-tours-sites-switch-layouts"
					selector={ `.dataviews__view-actions button[aria-label=${ CSS.escape(
						__( 'Layout' )
					) }]` }
					placement="bottom"
					inline
					// The footer in DataViews uses a z-index of 2, so we need to apply the same value to ensure our element does not appear behind it.
					popoverStyle={ { zIndex: 2 } }
				/>
				<GuidedTourStep
					id="hosting-dashboard-tours-sites-appearance-options"
					selector={ `.dataviews__view-actions button[aria-label=${ CSS.escape(
						_x( 'View options', 'View is used as a noun' )
					) }]` }
					placement="bottom"
					inline
					popoverStyle={ { zIndex: 2 } }
				/>
			</GuidedTourContextProvider>
		</>
	);
}
