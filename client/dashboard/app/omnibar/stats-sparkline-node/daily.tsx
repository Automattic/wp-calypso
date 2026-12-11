import { siteDailyVisitsQuery } from '@automattic/api-queries';
import { formatNumber, formatNumberCompact } from '@automattic/number-formatters';
import { useQuery } from '@tanstack/react-query';
import { __, _n, sprintf } from '@wordpress/i18n';
import clsx from 'clsx';
import { useId, useSyncExternalStore } from 'react';

const WIDTH = 88;
const HEIGHT = 20;
const STROKE_WIDTH = 1.5;
const BAR_GAP = 3;
// The panel's bars keep the same 4% floor, so a quiet day still shows.
const MIN_BAR_HEIGHT = HEIGHT * 0.04;

/**
 * A monotone cubic curve through evenly spaced points, ported from Jetpack's admin bar chart so both draw the same line.
 */
function monotonePath( ys: number[], h: number ) {
	const n = ys.length;
	const secants = ys.slice( 1 ).map( ( y, i ) => ( y - ys[ i ] ) / h );
	const tangents = ys.map( ( _, i ) => {
		if ( i === 0 || i === n - 1 ) {
			return 0;
		}
		const [ s0, s1 ] = [ secants[ i - 1 ], secants[ i ] ];
		return (
			( Math.sign( s0 ) + Math.sign( s1 ) ) *
				Math.min( Math.abs( s0 ), Math.abs( s1 ), Math.abs( s0 + s1 ) / 4 ) || 0
		);
	} );
	tangents[ 0 ] = ( 3 * secants[ 0 ] - tangents[ 1 ] ) / 2;
	tangents[ n - 1 ] = ( 3 * secants[ n - 2 ] - tangents[ n - 2 ] ) / 2;

	const round = ( value: number ) => Math.round( value * 100 ) / 100;
	let d = `M0,${ round( ys[ 0 ] ) }`;
	for ( let i = 1; i < n; i++ ) {
		const x0 = ( i - 1 ) * h;
		d += `C${ round( x0 + h / 3 ) },${ round( ys[ i - 1 ] + ( tangents[ i - 1 ] * h ) / 3 ) },${ round(
			x0 + ( 2 * h ) / 3
		) },${ round( ys[ i ] - ( tangents[ i ] * h ) / 3 ) },${ round( x0 + h ) },${ round( ys[ i ] ) }`;
	}
	return d;
}

/**
 * The chart type last picked on the site's Stats traffic chart, as
 * `client/my-sites/stats/stats-chart-tabs/chart-type.ts` saves it. Defaults to bars, as Stats does.
 */
function readSavedChartType( siteId: number ): 'bar' | 'line' {
	try {
		return localStorage.getItem( `jetpack_stats_chart_type_${ siteId }` ) === 'line'
			? 'line'
			: 'bar';
	} catch {
		return 'bar';
	}
}

// `saveChartType` fires it when the Stats page beside the omnibar switches chart type.
const CHART_TYPE_CHANGE_EVENT = 'jetpack-stats-chart-type-change';

function subscribeToChartType( onChange: () => void ) {
	window.addEventListener( CHART_TYPE_CHANGE_EVENT, onChange );
	window.addEventListener( 'storage', onChange );
	return () => {
		window.removeEventListener( CHART_TYPE_CHANGE_EVENT, onChange );
		window.removeEventListener( 'storage', onChange );
	};
}

/**
 * The views of the last few days as bars or a line, following the Stats chart type, or a Stats
 * label until there are enough days to draw them.
 */
export function DailySparkline( { siteId, days }: { siteId: number; days: number } ) {
	const { data } = useQuery( siteDailyVisitsQuery( siteId, days ) );
	const gradientId = `omnibar-stats-fill-${ useId() }`;
	const views = data && data.views.length > 1 ? data.views : null;
	const isLine =
		useSyncExternalStore( subscribeToChartType, () => readSavedChartType( siteId ) ) === 'line';

	let linePath = '';
	let areaPath = '';
	let bars: { x: number; y: number; width: number; height: number }[] = [];
	if ( views && ! isLine ) {
		const busiestDay = Math.max( ...views, 1 );
		const width = ( WIDTH - BAR_GAP * ( views.length - 1 ) ) / views.length;
		bars = views.map( ( value, index ) => {
			const height = Math.max( ( value / busiestDay ) * HEIGHT, MIN_BAR_HEIGHT );
			return { x: index * ( width + BAR_GAP ), y: HEIGHT - height, width, height };
		} );
	} else if ( views ) {
		const min = Math.min( ...views );
		const range = Math.max( ...views ) - min || 1;
		const ys = views.map(
			( value ) => STROKE_WIDTH / 2 + ( 1 - ( value - min ) / range ) * ( HEIGHT - STROKE_WIDTH )
		);
		linePath = monotonePath( ys, WIDTH / ( views.length - 1 ) );
		areaPath = `${ linePath }L${ WIDTH },${ HEIGHT }L0,${ HEIGHT }Z`;
	}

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
				{ isLine ? (
					<>
						<defs>
							<linearGradient id={ gradientId } x1="0" y1="0" x2="0" y2="1">
								<stop offset="0" stopColor="currentColor" stopOpacity={ 0.5 } />
								<stop offset="1" stopColor="currentColor" stopOpacity={ 0 } />
							</linearGradient>
						</defs>
						<path d={ areaPath } fill={ `url(#${ gradientId })` } />
						<path
							d={ linePath }
							fill="none"
							stroke="currentColor"
							strokeWidth={ STROKE_WIDTH }
							strokeLinecap="round"
						/>
					</>
				) : (
					bars.map( ( bar, index ) => (
						<rect
							key={ index }
							className="omnibar__stats-trend-bar"
							x={ bar.x }
							y={ bar.y }
							width={ bar.width }
							height={ bar.height }
							rx={ 1 }
						/>
					) )
				) }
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
	// A failed refetch keeps the last data, so show it rather than the error the toolbar line ignores.
	const showError = isError && ! data;
	const busiestDay = data ? Math.max( ...data.views, 1 ) : 1;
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
			{ /* Stays mounted while loading for the same Google Translate reason as the toolbar line. */ }
			<div className="omnibar__stats-panel-bars" aria-hidden="true" hidden={ showError }>
				{ data?.views.map( ( views, index ) => (
					<span
						key={ index }
						className="omnibar__stats-panel-bar"
						style={ { blockSize: `${ Math.max( ( views / busiestDay ) * 100, 4 ) }%` } }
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
