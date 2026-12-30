/**
 * @vitest-environment jsdom
 */

import { render } from '@testing-library/react';
import { useReducedMotion } from '@wordpress/compose';
import { createFoil } from '../create-foil';
import FoilEdge from '../index';

vi.mock( import( '@wordpress/compose' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useReducedMotion: vi.fn(),
} ) );
vi.mock( import( '../create-foil' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	createFoil: vi.fn(),
} ) );

const drawFoil = vi.fn();

describe( '<FoilEdge>', () => {
	beforeEach( () => {
		vi.useFakeTimers( {
			toFake: [ 'requestAnimationFrame', 'cancelAnimationFrame', 'performance' ],
		} );
		vi.stubGlobal(
			'ResizeObserver',
			class {
				constructor( private callback: () => void ) {}
				observe() {
					this.callback();
				}
				disconnect() {}
			}
		);
		vi.spyOn( HTMLCanvasElement.prototype, 'getContext' ).mockReturnValue( null );
		vi.mocked( createFoil ).mockReturnValue( drawFoil );
		vi.mocked( useReducedMotion ).mockReturnValue( false );
		drawFoil.mockClear();
	} );

	afterEach( () => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	} );

	test( 'draws a single still image with reduced motion', () => {
		vi.mocked( useReducedMotion ).mockReturnValue( true );
		render( <FoilEdge /> );

		vi.advanceTimersByTime( 3000 );

		expect( drawFoil ).toHaveBeenCalledTimes( 1 );
		expect( drawFoil.mock.lastCall?.[ 0 ].strength ).toBeGreaterThan( 0 );
		expect( drawFoil.mock.lastCall?.[ 0 ].front ).toBe( 1 );
		expect( drawFoil.mock.lastCall?.[ 0 ].tint ).toBeGreaterThan( 0 );
	} );

	test( 'draws nothing when the browser cannot draw the foil', () => {
		vi.mocked( createFoil ).mockReturnValue( null );
		render( <FoilEdge /> );

		vi.advanceTimersByTime( 1000 );

		expect( drawFoil ).not.toHaveBeenCalled();
	} );

	test( 'stops when the dialog closes', () => {
		const { unmount } = render( <FoilEdge /> );
		vi.advanceTimersByTime( 500 );
		unmount();

		const draws = drawFoil.mock.calls.length;
		vi.advanceTimersByTime( 1000 );
		expect( drawFoil ).toHaveBeenCalledTimes( draws );
	} );
} );
