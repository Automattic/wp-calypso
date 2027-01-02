/**
 * @vitest-environment jsdom
 */

import { screen, waitFor } from '@testing-library/react';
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
	let primaryEl: HTMLDivElement;

	beforeEach( () => {
		window.localStorage.clear();
		document.body.className = '';
		mockRecordReaderTracksEvent.mockClear();
		contentEl = document.createElement( 'div' );
		contentEl.id = 'content';
		primaryEl = document.createElement( 'div' );
		primaryEl.id = 'primary';
		contentEl.appendChild( primaryEl );
		document.body.appendChild( contentEl );
	} );

	afterEach( () => {
		vi.restoreAllMocks();
		contentEl.remove();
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

	// The class turns on the layout transitions, so spacing that changes while the Reader loads
	// (including a collapsed state restored from storage) snaps instead of animating.
	it( 'turns on the layout transitions only while the person toggles the sidebar', async () => {
		window.localStorage.setItem( 'calypso_reader_sidebar_collapsed_v1:42', 'true' );
		const user = userEvent.setup();
		renderWithProvider( <ReaderSidebarCollapseToggle />, {
			initialState: stateForUser( 42 ),
		} );

		expect( document.body ).toHaveClass( 'is-reader-sidebar-collapsed' );
		expect( document.body ).not.toHaveClass( 'is-reader-sidebar-toggling' );

		await user.click( screen.getByRole( 'button', { name: 'Expand sidebar' } ) );

		expect( document.body ).toHaveClass( 'is-reader-sidebar-toggling' );
		await waitFor( () => expect( document.body ).not.toHaveClass( 'is-reader-sidebar-toggling' ) );
	} );

	it( 'collapses the sidebar, places the expand button before #primary, moves focus, persists state, and tracks the toggle', async () => {
		const user = userEvent.setup();
		renderWithProvider( <ReaderSidebarCollapseToggle />, {
			initialState: stateForUser( 42 ),
		} );

		await user.click( screen.getByRole( 'button', { name: 'Collapse sidebar' } ) );

		expect( document.body ).toHaveClass( 'is-reader-sidebar-collapsed' );
		const expandButton = screen.getByRole( 'button', { name: 'Expand sidebar' } );
		expect( contentEl ).toContainElement( expandButton );
		expect(
			expandButton.compareDocumentPosition( primaryEl ) & Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
		expect( expandButton ).toHaveAttribute( 'aria-expanded', 'false' );
		expect( expandButton ).toHaveAttribute( 'aria-controls', 'secondary' );
		expect( expandButton ).toHaveFocus();
		expect( window.localStorage.getItem( 'calypso_reader_sidebar_collapsed_v1:42' ) ).toBe(
			'true'
		);
		expect( mockRecordReaderTracksEvent ).toHaveBeenCalledWith( 'calypso_reader_sidebar_toggle', {
			collapsed: 1,
		} );
	} );

	it( 'expands a collapsed sidebar, restores focus, persists state, and tracks the toggle', async () => {
		const user = userEvent.setup();
		window.localStorage.setItem( 'calypso_reader_sidebar_collapsed_v1:42', 'true' );
		renderWithProvider( <ReaderSidebarCollapseToggle />, {
			initialState: stateForUser( 42 ),
		} );

		await user.click( screen.getByRole( 'button', { name: 'Expand sidebar' } ) );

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

	it( 'restores persisted collapsed state on mount without stealing focus', () => {
		window.localStorage.setItem( 'calypso_reader_sidebar_collapsed_v1:42', 'true' );

		renderWithProvider( <ReaderSidebarCollapseToggle />, {
			initialState: stateForUser( 42 ),
		} );

		expect( document.body ).toHaveClass( 'is-reader-sidebar-collapsed' );
		const expandButton = screen.getByRole( 'button', { name: 'Expand sidebar' } );
		expect( expandButton ).toBeVisible();
		expect( expandButton ).not.toHaveFocus();
	} );

	it( 'removes the collapsed body class and portal host on unmount', () => {
		window.localStorage.setItem( 'calypso_reader_sidebar_collapsed_v1:42', 'true' );
		const { unmount } = renderWithProvider( <ReaderSidebarCollapseToggle />, {
			initialState: stateForUser( 42 ),
		} );

		unmount();

		expect( document.body ).not.toHaveClass( 'is-reader-sidebar-collapsed' );
		expect( screen.queryByRole( 'button', { name: 'Expand sidebar' } ) ).not.toBeInTheDocument();
		expect( Array.from( contentEl.children ) ).toEqual( [ primaryEl ] );
	} );

	it( 'isolates persisted collapsed state per user ID', () => {
		window.localStorage.setItem( 'calypso_reader_sidebar_collapsed_v1:42', 'true' );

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
		expect( screen.getByRole( 'button', { name: 'Expand sidebar' } ) ).toBeVisible();
	} );
} );
