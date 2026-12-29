import { useResizeObserver } from '@wordpress/compose';
import { scaleLinear, scaleTime } from 'd3-scale';
import { useTranslate } from 'i18n-calypso';
import { useState } from 'react';
import './style.scss';

const MAX_TICKS = 4;
const POINT_SIZE = 7;

const COLORS = {
	good: 'var(--studio-green-30)',
	needsImprovement: 'var(--studio-orange-40)',
	bad: 'var(--studio-red-50)',
};

const getStatus = ( value, [ good, needsImprovement ] ) => {
	if ( value < good ) {
		return 'good';
	}
	return value < needsImprovement ? 'needsImprovement' : 'bad';
};

const formatDate = ( date ) => date.toLocaleDateString( 'en', { month: 'short', day: '2-digit' } );

// The last 8 weeks, only used to draw the axes behind the "No history available" message.
const getPlaceholderPoints = ( value ) =>
	Array.from( { length: 8 }, ( _, index ) => {
		const date = new Date();
		date.setDate( date.getDate() - ( 8 - index ) * 7 );
		return { date, value };
	} );

const getLinePath = ( points ) =>
	points
		.map( ( { x, y, value }, index ) => {
			if ( isNaN( value ) ) {
				return '';
			}
			// Weeks without data leave a gap in the line.
			const isStart = index === 0 || isNaN( points[ index - 1 ].value );
			return `${ isStart ? 'M' : 'L' }${ x },${ y }`;
		} )
		.join( '' );

const Point = ( { x, y, status, ...props } ) => {
	const shapeProps = {
		...props,
		fill: COLORS[ status ],
		stroke: '#fff',
		strokeWidth: 2.5,
	};

	if ( status === 'good' ) {
		return <circle cx={ x } cy={ y } r={ POINT_SIZE } { ...shapeProps } />;
	}
	if ( status === 'needsImprovement' ) {
		return (
			<path
				d={ `M${ x - POINT_SIZE - 2 },${ y + POINT_SIZE }h${ 2 * POINT_SIZE + 4 }L${ x },${
					y - POINT_SIZE
				}Z` }
				{ ...shapeProps }
			/>
		);
	}
	return (
		<rect
			x={ x - POINT_SIZE }
			y={ y - POINT_SIZE }
			width={ 2 * POINT_SIZE }
			height={ 2 * POINT_SIZE }
			rx={ 3 }
			{ ...shapeProps }
		/>
	);
};

const HistoryChart = ( { data, range, height, isMobile } ) => {
	const translate = useTranslate();
	const [ resizeObserverRef, { width } ] = useResizeObserver();
	const [ tooltip, setTooltip ] = useState( null );
	const dataAvailable = data && data.some( ( { value } ) => ! isNaN( value ) );

	const renderChart = () => {
		const margin = { top: 20, right: 20, bottom: isMobile ? 60 : 40, left: 50 };
		const items = dataAvailable
			? data.map( ( { date, value } ) => ( { date: new Date( date ), value } ) )
			: getPlaceholderPoints( range[ 1 ] );

		const times = items.map( ( { date } ) => date.getTime() );
		const xScale = scaleTime()
			.domain( [ Math.min( ...times ), Math.max( ...times ) ] )
			.range( [ margin.left + 20, width - margin.right - 20 ] );

		const maxValue = Math.max(
			...items.map( ( { value } ) => value ).filter( ( value ) => ! isNaN( value ) )
		);
		const yScale = scaleLinear()
			.domain( [ 0, maxValue === 0 ? 1 : maxValue * 1.5 ] )
			.nice()
			.range( [ height - margin.bottom, margin.top ] );
		const formatValue = yScale.tickFormat( MAX_TICKS );

		const points = items.map( ( { date, value } ) => ( {
			date,
			value,
			x: xScale( date ),
			y: yScale( value ),
		} ) );
		const validPoints = points.filter( ( { value } ) => ! isNaN( value ) );

		return (
			<div className="drawing" style={ { width } }>
				<svg width={ width } height={ height }>
					{ yScale.ticks( MAX_TICKS ).map( ( value ) => (
						<g key={ value } transform={ `translate(${ margin.left },${ yScale( value ) })` }>
							<line x2={ width - margin.left - margin.right } stroke="#F6F7F7" />
							<text className="tick-label" x={ -9 } dy="0.32em" textAnchor="end">
								{ formatValue( value ) }
							</text>
						</g>
					) ) }
					{ points.map( ( { date, x } ) => (
						<g key={ x } transform={ `translate(${ x },${ height - margin.bottom })` }>
							<text
								className="tick-label"
								y={ 16 }
								dy="0.71em"
								textAnchor={ isMobile ? 'end' : 'middle' }
								transform={ isMobile ? 'rotate(-45)' : undefined }
							>
								{ formatDate( date ) }
							</text>
						</g>
					) ) }
					{ dataAvailable && (
						<>
							<linearGradient
								id="line-gradient"
								gradientUnits="userSpaceOnUse"
								x1={ 0 }
								x2={ width }
								y1={ 0 }
								y2={ 0 }
							>
								{ validPoints.map( ( { x, value } ) => (
									<stop
										key={ x }
										offset={ x / width }
										stopColor={ COLORS[ getStatus( value, range ) ] }
										stopOpacity={ 0.3 }
									/>
								) ) }
							</linearGradient>
							<path
								d={ getLinePath( points ) }
								stroke="url(#line-gradient)"
								strokeWidth={ 2 }
								fill="none"
							/>
							{ validPoints.map( ( point ) => (
								<Point
									key={ point.x }
									x={ point.x }
									y={ point.y }
									status={ getStatus( point.value, range ) }
									onMouseEnter={ () => setTooltip( point ) }
									onMouseLeave={ () => setTooltip( null ) }
								/>
							) ) }
						</>
					) }
				</svg>
				{ tooltip && (
					<div className="tooltip" style={ { left: tooltip.x, top: tooltip.y } }>
						{ tooltip.value }
					</div>
				) }
			</div>
		);
	};

	return (
		<div className="chart-container">
			{ resizeObserverRef }
			<div className="chart">
				{ width > 0 && renderChart() }
				{ ! dataAvailable && (
					<div className="info">
						<p className="heading">{ translate( 'No history available' ) }</p>
						<p>
							{ translate(
								'The Chrome User Experience Report collects speed data from real site visits. Sites with low-traffic don‘t provide enough data to generate historical trends.'
							) }
						</p>
					</div>
				) }
			</div>
		</div>
	);
};

export default HistoryChart;
