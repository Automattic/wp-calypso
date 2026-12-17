/**
 * @vitest-environment jsdom
 */
import { act, render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { StarterPreview } from '../index';

describe( 'StarterPreview', () => {
	let resize: ResizeObserverCallback;

	beforeEach( () => {
		vi.stubGlobal(
			'ResizeObserver',
			class {
				constructor( callback: ResizeObserverCallback ) {
					resize = callback;
				}
				observe() {}
				disconnect() {}
			}
		);
	} );

	afterEach( () => vi.unstubAllGlobals() );

	function setSize( width: number, height: number ) {
		act( () => {
			resize( [ { contentRect: { width, height } } as ResizeObserverEntry ], {} as ResizeObserver );
		} );
	}

	it( 'uses a real desktop viewport with the same aspect ratio as its box', () => {
		render( <StarterPreview src="https://example.com" title="Wedding website" /> );
		setSize( 800, 500 );
		const frame = screen.getByTitle( 'Preview of Wedding website' );
		expect( frame ).toHaveStyle( { width: '1600px', height: '1000px' } );
		expect( frame ).toHaveAttribute( 'tabindex', '-1' );
		expect( frame.parentElement ).not.toHaveClass( 'is-phone' );

		setSize( 1000, 625 );
		expect( frame ).toHaveStyle( { width: '1600px', height: '1000px' } );
	} );

	it( 'loads immediately and resizes the same frame from desktop to phone', () => {
		render( <StarterPreview src="https://example.com" title="Wedding website" /> );
		const frame = screen.getByTitle( 'Preview of Wedding website' );
		expect( frame ).toHaveAttribute( 'src', 'https://example.com' );
		expect( frame ).not.toHaveAttribute( 'loading', 'lazy' );
		setSize( 800, 400 );
		expect( frame ).toHaveStyle( { width: '1600px', height: '800px' } );
		setSize( 360, 480 );
		expect( screen.getByTitle( 'Preview of Wedding website' ) ).toBe( frame );
		expect( frame ).toHaveStyle( { width: '360px', height: '480px' } );
		expect( frame.parentElement ).toHaveClass( 'is-phone' );
	} );

	it( 'fits a phone inside the stage and can show desktop on a narrow screen', () => {
		const props = { src: 'https://example.com', title: 'Wedding website' };
		const { rerender } = render( <StarterPreview { ...props } device="mobile" /> );
		setSize( 195, 390 );
		const frame = screen.getByTitle( 'Preview of Wedding website' );
		expect( frame ).toHaveStyle( { width: '390px', height: '780px' } );
		expect( frame.parentElement ).toHaveClass( 'is-phone' );
		rerender( <StarterPreview { ...props } device="desktop" /> );
		setSize( 360, 225 );
		expect( screen.getByTitle( 'Preview of Wedding website' ) ).toBe( frame );
		expect( frame ).toHaveStyle( { width: '1600px', height: '1000px' } );
		expect( frame.parentElement ).not.toHaveClass( 'is-phone' );
	} );

	it( 'uses the actual mobile viewport and keeps interactive previews focusable', () => {
		render( <StarterPreview src="https://example.com" title="Wedding website" interactive /> );
		setSize( 342, 456 );
		const frame = screen.getByTitle( 'Preview of Wedding website' );
		expect( frame ).toHaveStyle( { width: '342px', height: '456px' } );
		expect( frame ).not.toHaveAttribute( 'tabindex' );
		expect( frame.parentElement ).toHaveClass( 'is-phone' );
	} );
} );
