/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { ReaderSidebarCollapseToggle } from '../reader-sidebar-collapse-toggle';

const mockRecordReaderTracksEvent = vi.fn();
vi.mock( 'calypso/state/reader/analytics/useRecordReaderTracksEvent', () => ( {
	useRecordReaderTracksEvent: () => mockRecordReaderTracksEvent,
} ) );

const stateForUser = ( id: number ) => ( {
	currentUser: {
		id,
	},
} );

describe( 'ReaderSidebarCollapseToggle', () => {
	let contentEl: HTMLDivElement;

	beforeEach( () => {
		window.localStorage.clear();
		document.body.className = '';
		mockRecordReaderTracksEvent.mockClear();
		contentEl = document.createElement( 'div' );
		contentEl.id = 'content';
		document.body.appendChild( contentEl );
	} );

	afterEach( () => {
		vi.restoreAllMocks();
		contentEl.remove();
		document.body.className = '';
	} );

	it( 'renders an expanded collapse button by default without collapsing the sidebar', () => {
		renderWithProvider( <ReaderSidebarCollapseToggle />, {
			initialState: stateForUser( 42 ),
		} );

		const collapseButton = screen.getByRole( 'button', { name: 'Collapse sidebar' } );
		expect( collapseButton ).toHaveAttribute( 'aria-expanded', 'true' );
		expect( collapseButton ).toHaveAttribute( 'aria-controls', 'secondary' );
		expect( screen.queryByRole( 'button', { name: 'Expand sidebar' } ) ).not.toBeInTheDocument();
		expect( document.body ).not.toHaveClass( 'is-reader-sidebar-collapsed' );
	} );

	it( 'collapses and expands the sidebar, updating body class, portal button, focus, storage, and Tracks', async () => {
		const user = userEvent.setup();
		renderWithProvider( <ReaderSidebarCollapseToggle />, {
			initialState: stateForUser( 42 ),
		} );

		await user.click( screen.getByRole( 'button', { name: 'Collapse sidebar' } ) );

		expect( document.body ).toHaveClass( 'is-reader-sidebar-collapsed' );
		const expandButton = screen.getByRole( 'button', { name: 'Expand sidebar' } );
		expect( contentEl ).toContainElement( expandButton );
		expect( expandButton ).toHaveAttribute( 'aria-expanded', 'false' );
		expect( expandButton ).toHaveAttribute( 'aria-controls', 'secondary' );
		expect( expandButton ).toHaveFocus();
		expect( window.localStorage.getItem( 'calypso_reader_sidebar_collapsed_v1:42' ) ).toBe(
			'true'
		);
		expect( mockRecordReaderTracksEvent ).toHaveBeenCalledWith( 'calypso_reader_sidebar_toggle', {
			collapsed: 1,
		} );

		await user.click( expandButton );

		expect( document.body ).not.toHaveClass( 'is-reader-sidebar-collapsed' );
		expect( screen.queryByRole( 'button', { name: 'Expand sidebar' } ) ).not.toBeInTheDocument();
		const collapseButton = screen.getByRole( 'button', { name: 'Collapse sidebar' } );
		expect( collapseButton ).toHaveAttribute( 'aria-expanded', 'true' );
		expect( collapseButton ).toHaveFocus();
		expect( window.localStorage.getItem( 'calypso_reader_sidebar_collapsed_v1:42' ) ).toBe(
			'false'
		);
		expect( mockRecordReaderTracksEvent ).toHaveBeenCalledWith( 'calypso_reader_sidebar_toggle', {
			collapsed: 0,
		} );
	} );

	it( 'restores persisted collapsed state for the same user, cleans up on unmount, and isolates other users', () => {
		window.localStorage.setItem( 'calypso_reader_sidebar_collapsed_v1:42', 'true' );

		const { unmount } = renderWithProvider( <ReaderSidebarCollapseToggle />, {
			initialState: stateForUser( 42 ),
		} );

		expect( document.body ).toHaveClass( 'is-reader-sidebar-collapsed' );
		const expandButton = screen.getByRole( 'button', { name: 'Expand sidebar' } );
		expect( expandButton ).not.toHaveFocus();

		unmount();
		expect( document.body ).not.toHaveClass( 'is-reader-sidebar-collapsed' );

		renderWithProvider( <ReaderSidebarCollapseToggle />, {
			initialState: stateForUser( 99 ),
		} );

		expect( document.body ).not.toHaveClass( 'is-reader-sidebar-collapsed' );
		expect( screen.queryByRole( 'button', { name: 'Expand sidebar' } ) ).not.toBeInTheDocument();
	} );

	it( 'continues toggling when localStorage throws', async () => {
		const user = userEvent.setup();
		vi.spyOn( Storage.prototype, 'getItem' ).mockImplementation( () => {
			throw new Error( 'SecurityError' );
		} );
		vi.spyOn( Storage.prototype, 'setItem' ).mockImplementation( () => {
			throw new Error( 'QuotaExceededError' );
		} );

		renderWithProvider( <ReaderSidebarCollapseToggle />, {
			initialState: stateForUser( 42 ),
		} );

		await user.click( screen.getByRole( 'button', { name: 'Collapse sidebar' } ) );

		expect( document.body ).toHaveClass( 'is-reader-sidebar-collapsed' );
		expect( screen.getByRole( 'button', { name: 'Expand sidebar' } ) ).toBeInTheDocument();
	} );
} );
