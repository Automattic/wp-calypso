/**
 * @vitest-environment jsdom
 */
import { render } from '@testing-library/react';
import SignupBackdrop, { LAST_PATTERN_KEY, PATTERNS, pickPattern } from '../signup-backdrop';

const setSearch = ( search: string ) =>
	window.history.replaceState( null, '', `/signup${ search }` );

describe( 'pickPattern', () => {
	beforeEach( () => {
		window.localStorage.clear();
		setSearch( '' );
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

	it( 'can be pinned with ?art= for screenshots', () => {
		setSearch( '?art=rings' );
		window.localStorage.setItem( LAST_PATTERN_KEY, 'rings' );
		expect( pickPattern() ).toBe( 'rings' );
	} );

	it( 'ignores a pinned name that is not a pattern', () => {
		setSearch( '?art=nope' );
		expect( Object.keys( PATTERNS ) ).toContain( pickPattern() );
	} );
} );

describe( 'SignupBackdrop', () => {
	it( 'renders the picked pattern as a decorative image', () => {
		setSearch( '?art=halftone' );
		const { container } = render( <SignupBackdrop /> );

		const backdrop = container.querySelector( '.a4a-signup-v3-backdrop' );
		expect( backdrop ).toHaveAttribute( 'aria-hidden', 'true' );
		expect( backdrop?.querySelector( 'img' ) ).toHaveAttribute( 'alt', '' );
	} );
} );
