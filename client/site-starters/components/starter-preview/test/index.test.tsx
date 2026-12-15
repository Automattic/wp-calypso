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

	it( 'uses the actual mobile viewport and keeps interactive previews focusable', () => {
		render( <StarterPreview src="https://example.com" title="Wedding website" interactive /> );
		setSize( 342, 456 );
		const frame = screen.getByTitle( 'Preview of Wedding website' );
		expect( frame ).toHaveStyle( { width: '342px', height: '456px' } );
		expect( frame ).not.toHaveAttribute( 'tabindex' );
		expect( frame.parentElement ).toHaveClass( 'is-phone' );
	} );
} );
