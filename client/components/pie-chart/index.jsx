import { useTranslate } from 'i18n-calypso';
import { useState } from 'react';
import { sortData } from './legend';

import './style.scss';

const SVG_SIZE = 300;

// Bottom left position relative to the cursor for the tooltip,
// which is the tooltip width offset the distance from the right edge to the arrow.
const TOOLTIP_OFFSET_X = -207;

function getSlicePath( startAngle, endAngle, outerRadius, innerRadius ) {
	const point = ( angle, radius ) =>
		`${ radius * Math.sin( angle ) },${ -radius * Math.cos( angle ) }`;
	const arcTo = ( angle, radius, sweep ) =>
		`A${ radius },${ radius } 0 0 ${ sweep } ${ point( angle, radius ) }`;
	// SVG can't draw a full circle as one arc, so every slice is drawn as two halves.
	const midAngle = ( startAngle + endAngle ) / 2;

	return [
		`M${ point( startAngle, outerRadius ) }`,
		arcTo( midAngle, outerRadius, 1 ),
		arcTo( endAngle, outerRadius, 1 ),
		`L${ point( endAngle, innerRadius ) }`,
		innerRadius > 0 && arcTo( midAngle, innerRadius, 0 ),
		innerRadius > 0 && arcTo( startAngle, innerRadius, 0 ),
		'Z',
	]
		.filter( Boolean )
		.join( '' );
}

function PieChart( {
	data,
	title = null,
	donut = false,
	startAngle = -Math.PI,
	hasTooltip = false,
	svgSize = SVG_SIZE,
} ) {
	const translate = useTranslate();
	const [ tooltip, setTooltip ] = useState( null );

	const dataTotal = data.reduce( ( sum, { value } ) => sum + value, 0 );
	const radius = svgSize / 2;

	const showTooltip = ( event, datum ) => {
		const { left, top } = event.currentTarget.ownerSVGElement.getBoundingClientRect();
		setTooltip( {
			datum,
			style: { left: event.clientX - left + TOOLTIP_OFFSET_X, top: event.clientY - top },
		} );
	};

	const renderSlices = () => {
		let endAngle = startAngle;

		return sortData( data ).map( ( datum ) => {
			const sliceStart = endAngle;
			endAngle += ( datum.value / dataTotal ) * 2 * Math.PI;

			return (
				<path
					className={ `pie-chart__chart-section-${ datum.sectionNum }` }
					key={ datum.name }
					d={ getSlicePath( sliceStart, endAngle, radius, donut ? svgSize / 4 : 0 ) }
					onMouseMove={ hasTooltip ? ( event ) => showTooltip( event, datum ) : undefined }
					onMouseLeave={ hasTooltip ? () => setTooltip( null ) : undefined }
				/>
			);
		} );
	};

	const chart = (
		<svg
			className="pie-chart__chart-drawing"
			width={ hasTooltip ? svgSize : undefined }
			height={ hasTooltip ? svgSize : undefined }
			viewBox={ `0 0 ${ svgSize } ${ svgSize }` }
			preserveAspectRatio="xMidYMid meet"
		>
			<g transform={ `translate(${ radius }, ${ radius })` }>
				{ dataTotal > 0 ? (
					renderSlices()
				) : (
					<circle cx={ 0 } cy={ 0 } r={ radius } className="pie-chart__chart-drawing-empty" />
				) }
			</g>
		</svg>
	);

	return (
		<div className="pie-chart">
			{ hasTooltip ? (
				<div className="pie-chart__chart-container">
					{ tooltip && (
						<div className="pie-chart__tooltip" style={ tooltip.style }>
							{ tooltip.datum.icon }
							<div className="pie-chart__tooltip-content">
								<div>{ tooltip.datum.name }</div>
								<div>{ Math.round( ( tooltip.datum.value / dataTotal ) * 100 ) }%</div>
							</div>
						</div>
					) }
					{ chart }
				</div>
			) : (
				chart
			) }

			{ title && (
				<h2 className="pie-chart__title">
					{ 'string' === typeof title ? title : title( translate, dataTotal ) }
				</h2>
			) }
		</div>
	);
}

export default PieChart;
