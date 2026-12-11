import { siteDailyVisitsQuery } from '@automattic/api-queries';
import { formatNumber, formatNumberCompact } from '@automattic/number-formatters';
import { useQuery } from '@tanstack/react-query';
import { __, _n, sprintf } from '@wordpress/i18n';
import clsx from 'clsx';

const WIDTH = 88;
const HEIGHT = 20;
const BAR_GAP = 3;
// A quiet day keeps a sliver of a bar, in the toolbar and in the panel alike.
const MIN_BAR_SHARE = 0.04;

/**
 * Each day's share of the busiest day, never below the minimum bar.
 */
function barShares( views: number[] ) {
	const busiestDay = Math.max( ...views, 1 );
	return views.map( ( value ) => Math.max( value / busiestDay, MIN_BAR_SHARE ) );
}

/**
 * The views of the last few days as bars, as Stats draws them by default, or a Stats label until
 * there are enough days to draw them.
 */
export function DailySparkline( { siteId, days }: { siteId: number; days: number } ) {
	const { data } = useQuery( siteDailyVisitsQuery( siteId, days ) );
	const views = data && data.views.length > 1 ? data.views : null;
	const barWidth = views ? ( WIDTH - BAR_GAP * ( views.length - 1 ) ) / views.length : 0;

	// Both stay mounted and only toggle visibility: swapping them crashes under Google Translate (react/react#11538).
	return (
		<>
			<span className="omnibar__stats-trend-label" hidden={ !! views }>
				{ __( 'Stats' ) }
			</span>
			<svg
				className={ clsx( 'omnibar__stats-trend', ! views && 'is-hidden' ) }
				width={ WIDTH }
				height={ HEIGHT }
				viewBox={ `0 0 ${ WIDTH } ${ HEIGHT }` }
				aria-hidden="true"
				focusable="false"
			>
				{ views &&
					barShares( views ).map( ( share, index ) => (
						<rect
							key={ index }
							className="omnibar__stats-trend-bar"
							x={ index * ( barWidth + BAR_GAP ) }
							y={ HEIGHT - share * HEIGHT }
							width={ barWidth }
							height={ share * HEIGHT }
						/>
					) ) }
			</svg>
		</>
	);
}

/**
 * The hover panel: a bar per day and the total views and visitors, or why they are missing.
 */
export function DailyPanel( { siteId, days }: { siteId: number; days: number } ) {
	const { data, isError } = useQuery( siteDailyVisitsQuery( siteId, days ) );
	const sum = ( values: number[] ) => values.reduce( ( total, value ) => total + value, 0 );
	// A failed refetch keeps the last data, so show it rather than the error the toolbar chart ignores.
	const showError = isError && ! data;
	const total = ( values?: number[] ) => ( values ? formatNumberCompact( sum( values ) ) : '–' );
	const fullTotal = ( values?: number[] ) => ( values ? formatNumber( sum( values ) ) : undefined );

	return (
		<div className="omnibar__stats-panel">
			<div className="omnibar__stats-panel-title">
				{ sprintf(
					/* translators: %d: Number of days. */
					_n( 'Last %d day', 'Last %d days', days ),
					days
				) }
			</div>
			{ /* Stays mounted while loading for the same Google Translate reason as the toolbar chart. */ }
			<div className="omnibar__stats-panel-bars" aria-hidden="true" hidden={ showError }>
				{ data &&
					barShares( data.views ).map( ( share, index ) => (
						<span
							key={ index }
							className="omnibar__stats-panel-bar"
							style={ { blockSize: `${ share * 100 }%` } }
						/>
					) ) }
			</div>
			<dl className="omnibar__stats-panel-metrics" hidden={ showError }>
				<div>
					<dt>{ __( 'Views' ) }</dt>
					<dd title={ fullTotal( data?.views ) }>{ total( data?.views ) }</dd>
				</div>
				<div>
					<dt>{ __( 'Visitors' ) }</dt>
					<dd title={ fullTotal( data?.visitors ) }>{ total( data?.visitors ) }</dd>
				</div>
			</dl>
			<p className="omnibar__stats-panel-error" hidden={ ! showError }>
				{ __( 'Stats are unavailable right now.' ) }
			</p>
		</div>
	);
}
