/**
 * @vitest-environment jsdom
 */
import { render } from '@testing-library/react';
import SignupBackdrop, { LAST_PATTERN_KEY, PATTERNS, pickPattern } from '../signup-backdrop';

describe( 'pickPattern', () => {
	beforeEach( () => {
		window.localStorage.clear();
	} );

	it( 'never picks the pattern the last page load showed', () => {
		for ( const last of Object.keys( PATTERNS ) ) {
			for ( const roll of [ 0, 0.5, 0.999 ] ) {
				window.localStorage.setItem( LAST_PATTERN_KEY, last );
				expect( pickPattern( () => roll ) ).not.toBe( last );
			}
		}
	} );

	it( 'remembers what it picked for the next load', () => {
		const picked = pickPattern( () => 0 );
		expect( window.localStorage.getItem( LAST_PATTERN_KEY ) ).toBe( picked );
	} );
} );

describe( 'SignupBackdrop', () => {
	it( 'renders the picked pattern as a decorative image', () => {
		const { container } = render( <SignupBackdrop /> );

		const backdrop = container.querySelector( '.a4a-signup-v3-backdrop' );
		expect( backdrop ).toHaveAttribute( 'aria-hidden', 'true' );
		expect( backdrop?.querySelector( 'img' ) ).toHaveAttribute( 'alt', '' );
	} );
} );
