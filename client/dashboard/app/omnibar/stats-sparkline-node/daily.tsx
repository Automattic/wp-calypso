import { siteDailyVisitsQuery } from '@automattic/api-queries';
import { formatNumber, formatNumberCompact } from '@automattic/number-formatters';
import { useQuery } from '@tanstack/react-query';
import { __, _n, sprintf } from '@wordpress/i18n';
import { area, curveMonotoneX, line } from 'd3-shape';
import { useId } from 'react';

const WIDTH = 88;
const HEIGHT = 20;
const STROKE_WIDTH = 1.5;

/**
 * The views line of the last few days, matching the one Jetpack draws in wp-admin, or a Stats label until it can draw it.
 */
export function DailySparkline( { siteId, days }: { siteId: number; days: number } ) {
	const { data } = useQuery( siteDailyVisitsQuery( siteId, days ) );
	// Some React versions put `:` or `«` in ids, which break `url(#id)`.
	const gradientId = `omnibar-stats-fill-${ useId().replace( /[^\w-]/g, '' ) }`;

	// Like wp-admin, keep the entry point while stats load or fail, and when there are too few days to draw a line.
	if ( ! data || data.views.length < 2 ) {
		return <span className="omnibar__stats-trend-label">{ __( 'Stats' ) }</span>;
	}

	const min = Math.min( ...data.views );
	const range = Math.max( ...data.views ) - min || 1;
	const x = ( _: number, index: number ) => ( index * WIDTH ) / ( data.views.length - 1 );
	const y = ( value: number ) =>
		STROKE_WIDTH / 2 + ( 1 - ( value - min ) / range ) * ( HEIGHT - STROKE_WIDTH );

	const linePath = line< number >().x( x ).y( y ).curve( curveMonotoneX )( data.views );
	const areaPath = area< number >().x( x ).y0( HEIGHT ).y1( y ).curve( curveMonotoneX )(
		data.views
	);

	return (
		<svg
			className="omnibar__stats-trend"
			width={ WIDTH }
			height={ HEIGHT }
			viewBox={ `0 0 ${ WIDTH } ${ HEIGHT }` }
			aria-hidden="true"
			focusable="false"
		>
			<defs>
				<linearGradient id={ gradientId } x1="0" y1="0" x2="0" y2="1">
					<stop offset="0" stopColor="currentColor" stopOpacity={ 0.5 } />
					<stop offset="1" stopColor="currentColor" stopOpacity={ 0 } />
				</linearGradient>
			</defs>
			<path d={ areaPath ?? '' } fill={ `url(#${ gradientId })` } />
			<path
				d={ linePath ?? '' }
				fill="none"
				stroke="currentColor"
				strokeWidth={ STROKE_WIDTH }
				strokeLinecap="round"
			/>
		</svg>
	);
}

/**
 * The hover panel: a bar per day and the total views and visitors, or why they are missing.
 */
export function DailyPanel( { siteId, days }: { siteId: number; days: number } ) {
	const { data, isError } = useQuery( siteDailyVisitsQuery( siteId, days ) );
	const sum = ( values: number[] ) => values.reduce( ( total, value ) => total + value, 0 );

	let body = null;
	if ( isError ) {
		body = (
			<p className="omnibar__stats-panel-error">{ __( 'Stats are unavailable right now.' ) }</p>
		);
	} else if ( data ) {
		const busiestDay = Math.max( ...data.views, 1 );
		const totalViews = sum( data.views );
		const totalVisitors = sum( data.visitors );
		body = (
			<>
				<div className="omnibar__stats-panel-bars" aria-hidden="true">
					{ data.views.map( ( views, index ) => (
						<span
							key={ index }
							className="omnibar__stats-panel-bar"
							style={ { blockSize: `${ Math.max( ( views / busiestDay ) * 100, 4 ) }%` } }
						/>
					) ) }
				</div>
				<dl className="omnibar__stats-panel-metrics">
					<div>
						<dt>{ __( 'Views' ) }</dt>
						<dd title={ formatNumber( totalViews ) }>{ formatNumberCompact( totalViews ) }</dd>
					</div>
					<div>
						<dt>{ __( 'Visitors' ) }</dt>
						<dd title={ formatNumber( totalVisitors ) }>
							{ formatNumberCompact( totalVisitors ) }
						</dd>
					</div>
				</dl>
			</>
		);
	}

	return (
		<div className="omnibar__stats-panel">
			<div className="omnibar__stats-panel-title">
				{ sprintf(
					/* translators: %d: Number of days. */
					_n( 'Last %d day', 'Last %d days', days ),
					days
				) }
			</div>
			{ body }
		</div>
	);
}
