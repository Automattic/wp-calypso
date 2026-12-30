import clsx from 'clsx';
import { localize } from 'i18n-calypso';
import { Component } from 'react';
import { connect } from 'react-redux';
import { compose } from 'redux';
import Chart from 'calypso/components/chart';
import Legend from 'calypso/components/chart/legend';
import { withPerformanceTrackerStop } from 'calypso/lib/performance-tracking';
import { recordGoogleEvent } from 'calypso/state/analytics/actions';
import { isLoadingTabs, getCountRecords } from 'calypso/state/stats/email-chart-tabs/selectors';
import { getSelectedSiteId } from 'calypso/state/ui/selectors';
import StatsEmptyState from '../stats-empty-state';
import StatsModulePlaceholder from '../stats-module/placeholder';
import { buildChartData, getQueryDate } from './utility';

import './style.scss';

class StatModuleChartTabs extends Component {
	onLegendClick = ( chartItem ) => {
		const activeLegend = this.props.activeLegend.slice();
		const chartIndex = activeLegend.indexOf( chartItem );
		let gaEventAction;
		if ( -1 === chartIndex ) {
			activeLegend.push( chartItem );
			gaEventAction = ' on';
		} else {
			activeLegend.splice( chartIndex );
			gaEventAction = ' off';
		}
		this.props.recordGoogleEvent(
			'Stats',
			`Toggled Nested Chart ${ chartItem } ${ gaEventAction }`
		);
		this.props.onChangeLegend( activeLegend );
	};

	render() {
		const { isActiveTabLoading, onChangeMaxBars } = this.props;

		const classes = [
			'is-chart-tabs',
			{
				'is-loading': isActiveTabLoading,
			},
		];

		const chartData = this.props.chartData;

		/* pass bars count as `key` to disable transitions between tabs with different column count */
		return (
			<div className={ clsx( ...classes ) }>
				<Legend
					activeCharts={ this.props.activeLegend }
					activeTab={ this.props.activeTab }
					availableCharts={ this.props.availableLegend }
					clickHandler={ this.onLegendClick }
					tabs={ this.props.charts }
				/>
				{ /* eslint-disable-next-line wpcalypso/jsx-classname-namespace */ }
				<StatsModulePlaceholder className="is-chart" isLoading={ isActiveTabLoading } />
				<Chart
					barClick={ this.props.barClick }
					data={ chartData }
					minBarWidth={ 35 }
					sliceFromBeginning={ false }
					onChangeMaxBars={ onChangeMaxBars }
				>
					<StatsEmptyState />
				</Chart>
			</div>
		);
	}
}

const NO_SITE_STATE = {
	siteId: null,
	counts: [],
	chartData: [],
};

const connectComponent = connect(
	(
		state,
		{
			activeLegend,
			period: { period, endOf },
			chartTab,
			queryDate,
			postId,
			statType,
			onChangeMaxBars,
			maxBars,
		}
	) => {
		const siteId = getSelectedSiteId( state );
		if ( ! siteId ) {
			return NO_SITE_STATE;
		}

		const quantity = 'hour' === period ? 24 : 30;
		const counts = getCountRecords( state, siteId, postId, period, statType );
		const date = getQueryDate( queryDate, state, siteId, period, quantity );
		const chartData = buildChartData( activeLegend, chartTab, counts, period, queryDate );
		const maxBarsForRequest = 'hour' === period ? quantity : maxBars;
		const isActiveTabLoading = isLoadingTabs(
			state,
			siteId,
			postId,
			period,
			statType,
			endOf.format( 'YYYY-MM-DD' ),
			chartData.length,
			maxBarsForRequest
		);
		const queryKey = `${ date }-${ period }-${ quantity }-${ siteId }`;

		return {
			chartData,
			counts,
			isActiveTabLoading,
			queryKey,
			siteId,
			onChangeMaxBars,
		};
	},
	{ recordGoogleEvent }
);

export default compose(
	localize,
	connectComponent
)( withPerformanceTrackerStop( StatModuleChartTabs ) );
