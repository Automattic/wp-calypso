/**
 * @vitest-environment jsdom
 */
import { render } from '@testing-library/react';
import Sparkline from '../index';

test.each( [
	[ 'spans the range of the data', [ 0, 10, 5 ], '0,100 50,0 100,50', '50%', '0%' ],
	[ 'centers a flat line', [ 0, 0, 0 ], '0,50 50,50 100,50', '50%', '50%' ],
] )( '%s', ( _, data, points, cx, cy ) => {
	const { container } = render( <Sparkline data={ data } highlightIndex={ 1 } /> );

	expect( container.querySelector( 'polyline' ) ).toHaveAttribute( 'points', points );
	expect( container.querySelector( 'circle' ) ).toHaveAttribute( 'cx', cx );
	expect( container.querySelector( 'circle' ) ).toHaveAttribute( 'cy', cy );
} );
