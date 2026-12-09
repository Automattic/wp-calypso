/**
 * @vitest-environment jsdom
 */

import { fireEvent, render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import VirtualizedList from '../virtualized-list';

const items = Array.from( { length: 100 }, ( _, index ) => `Row ${ index }` );

describe( 'VirtualizedList', () => {
	beforeEach( () => {
		vi.spyOn( window, 'scrollTo' ).mockImplementation( () => {} );
		// jsdom lays nothing out; give the page's root the window's height, as a browser does.
		Object.defineProperty( document.documentElement, 'clientHeight', {
			configurable: true,
			value: window.innerHeight,
		} );
	} );

	afterEach( () => {
		vi.restoreAllMocks();
		delete ( document.documentElement as { clientHeight?: number } ).clientHeight;
		Object.defineProperty( window, 'scrollY', { configurable: true, value: 0 } );
	} );

	// Without this, a list that scrolls with the page never renders rows past the first screen.
	it( 'renders the rows scrolled to when the list scrolls with the page', async () => {
		render(
			<VirtualizedList items={ items }>
				{ ( { item, key, style } ) => (
					<div key={ key } style={ style }>
						{ item }
					</div>
				) }
			</VirtualizedList>
		);
		expect( await screen.findByText( 'Row 0' ) ).toBeVisible();
		expect( screen.queryByText( 'Row 55' ) ).not.toBeInTheDocument();

		Object.defineProperty( window, 'scrollY', { configurable: true, value: 5000 } );
		fireEvent.scroll( window );

		expect( await screen.findByText( 'Row 55' ) ).toBeVisible();
	} );
} );
