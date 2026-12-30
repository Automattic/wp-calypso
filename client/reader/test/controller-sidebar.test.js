/**
 * @vitest-environment jsdom
 */

import configureStore from 'redux-mock-store';
import { vi } from 'vitest';
import { sidebar } from '../controller';

const mockStore = configureStore();

const runSidebar = ( userId ) => {
	const context = { path: '/reader', store: mockStore( { currentUser: { id: userId } } ) };
	sidebar( context, vi.fn() );
	return context;
};

// The controller restores a saved collapsed sidebar before the sidebar's chunk loads, so a
// collapsed reload paints the stream at its collapsed position instead of shifting once it loads.
describe( 'sidebar', () => {
	beforeEach( () => {
		window.localStorage.clear();
		document.body.className = '';
	} );

	it.each( [
		[ 'a saved collapsed state', 'calypso_reader_sidebar_collapsed_v1:42', 'true', true ],
		[ 'a saved expanded state', 'calypso_reader_sidebar_collapsed_v1:42', 'false', false ],
		[ "another user's collapsed state", 'calypso_reader_sidebar_collapsed_v1:7', 'true', false ],
	] )(
		'applies the collapsed layout for %s before the sidebar loads',
		( _, key, value, collapsed ) => {
			window.localStorage.setItem( key, value );

			const context = runSidebar( 42 );

			expect( document.body.classList.contains( 'is-reader-sidebar-collapsed' ) ).toBe( collapsed );
			expect( context.secondary ).toBeTruthy();
		}
	);

	it( 'leaves logged-out pages alone', () => {
		window.localStorage.setItem( 'calypso_reader_sidebar_collapsed_v1:42', 'true' );

		const context = runSidebar( null );

		expect( document.body ).not.toHaveClass( 'is-reader-sidebar-collapsed' );
		expect( context.secondary ).toBeUndefined();
	} );
} );
