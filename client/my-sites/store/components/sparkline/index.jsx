/**
 * Draws `data` as a line across the full width, with a dot on the value at `highlightIndex`.
 * Positions are percentages, so the browser scales the chart without measuring it.
 */
const Sparkline = ( { data, highlightIndex } ) => {
	const min = Math.min( ...data );
	const max = Math.max( ...data );
	const getX = ( index ) => ( data.length > 1 ? ( index / ( data.length - 1 ) ) * 100 : 50 );
	const getY = ( value ) => ( max > min ? ( ( max - value ) / ( max - min ) ) * 100 : 50 );

	return (
		<svg className="sparkline__chart">
			<svg viewBox="0 0 100 100" preserveAspectRatio="none">
				<polyline
					className="sparkline__line"
					points={ data
						.map( ( value, index ) => `${ getX( index ) },${ getY( value ) }` )
						.join( ' ' ) }
				/>
			</svg>
			<circle
				className="sparkline__highlight"
				cx={ `${ getX( highlightIndex ) }%` }
				cy={ `${ getY( data[ highlightIndex ] ) }%` }
				r={ 3.5 }
			/>
		</svg>
	);
};

export default Sparkline;
