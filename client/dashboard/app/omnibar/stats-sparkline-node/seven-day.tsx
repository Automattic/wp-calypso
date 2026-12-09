import { siteDailyVisitsQuery } from '@automattic/api-queries';
import { formatNumber, formatNumberCompact } from '@automattic/number-formatters';
import { useSuspenseQuery } from '@tanstack/react-query';
import { __, _n, sprintf } from '@wordpress/i18n';
import { area, curveMonotoneX, line } from 'd3-shape';
import { useId } from 'react';

export const SEVEN_DAYS = 7;

const WIDTH = 88;
const HEIGHT = 20;
const STROKE_WIDTH = 1.5;

/**
 * The views line of the last 7 days, matching the one Jetpack draws in wp-admin.
 */
export function SevenDaySparkline( { siteId, label }: { siteId: number; label: string } ) {
	const { data } = useSuspenseQuery( siteDailyVisitsQuery( siteId, SEVEN_DAYS ) );
	// SVG references break on the colons and guillemets React puts in ids.
	const gradientId = `omnibar-stats-fill-${ useId().replace( /[^\w-]/g, '' ) }`;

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
		<>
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
			<span className="wpcom-stats-sparkline-accessible-label">{ label }</span>
		</>
	);
}

/**
 * The hover panel: a bar per day and the 7-day views and visitors.
 */
export function SevenDayPanel( { siteId }: { siteId: number } ) {
	const { data } = useSuspenseQuery( siteDailyVisitsQuery( siteId, SEVEN_DAYS ) );
	const busiestDay = Math.max( ...data.views, 1 );
	const sum = ( values: number[] ) => values.reduce( ( total, value ) => total + value, 0 );

	return (
		<div className="omnibar__stats-panel">
			<div className="omnibar__stats-panel-title">
				{ sprintf(
					/* translators: %d: Number of days. */
					_n( 'Last %d day', 'Last %d days', SEVEN_DAYS ),
					SEVEN_DAYS
				) }
			</div>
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
					<dd title={ formatNumber( sum( data.views ) ) }>
						{ formatNumberCompact( sum( data.views ) ) }
					</dd>
				</div>
				<div>
					<dt>{ __( 'Visitors' ) }</dt>
					<dd title={ formatNumber( sum( data.visitors ) ) }>
						{ formatNumberCompact( sum( data.visitors ) ) }
					</dd>
				</div>
			</dl>
		</div>
	);
}
