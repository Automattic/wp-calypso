/**
 * @vitest-environment jsdom
 */
import { disable, enable } from '@automattic/calypso-config';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import preferences from 'calypso/state/preferences/reducer';
import { renderWithProvider as render } from 'calypso/test-helpers/testing-library';
import { ViewMenu } from '..';

const mockRecordReaderTracksEvent = vi.fn();
vi.mock( 'calypso/state/reader/analytics/useRecordReaderTracksEvent', () => ( {
	useRecordReaderTracksEvent: () => mockRecordReaderTracksEvent,
} ) );

const renderMenu = ( remoteValues = {}, userId: number | null = 1 ) =>
	render( <ViewMenu />, {
		initialState: { currentUser: { id: userId }, preferences: { remoteValues } },
		reducers: { preferences },
	} );

const openMenu = ( user: ReturnType< typeof userEvent.setup > ) =>
	user.click( screen.getByRole( 'button', { name: 'View options' } ) );

describe( 'ViewMenu', () => {
	beforeEach( () => {
		mockRecordReaderTracksEvent.mockClear();
	} );

	afterEach( () => {
		nock.cleanAll();
	} );

	it( 'offers the three views, with Summary selected by default', async () => {
		const user = userEvent.setup();
		renderMenu();
		await openMenu( user );

		// The menu fades in.
		await waitFor( () => expect( screen.getByRole( 'group', { name: 'View' } ) ).toBeVisible() );
		expect( screen.getAllByRole( 'menuitemradio' ).map( ( item ) => item.textContent ) ).toEqual( [
			'Compact',
			'Summary',
			'Full post',
		] );
		expect( screen.getByRole( 'menuitemradio', { checked: true } ) ).toHaveTextContent( 'Summary' );
	} );

	it( 'selects the saved view', async () => {
		const user = userEvent.setup();
		renderMenu( { reader_view: 'full-post' } );
		await openMenu( user );

		expect( screen.getByRole( 'menuitemradio', { checked: true } ) ).toHaveTextContent(
			'Full post'
		);
	} );

	it( 'saves the chosen view and closes the menu', async () => {
		const user = userEvent.setup();
		const request = nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/me/preferences', {
				calypso_preferences: { reader_view: 'compact' },
			} )
			.reply( 200, { calypso_preferences: { reader_view: 'compact' } } );
		renderMenu();
		await openMenu( user );
		await user.click( screen.getByRole( 'menuitemradio', { name: 'Compact' } ) );

		await waitFor( () => expect( request.isDone() ).toBe( true ) );
		expect( screen.queryByRole( 'menu' ) ).not.toBeInTheDocument();
		expect( mockRecordReaderTracksEvent ).toHaveBeenCalledWith( 'calypso_reader_view_selected', {
			view: 'compact',
		} );

		await openMenu( user );
		expect( screen.getByRole( 'menuitemradio', { checked: true } ) ).toHaveTextContent( 'Compact' );
	} );

	it( 'is hidden from logged-out visitors, and when the new views are off', () => {
		const { unmount } = renderMenu( {}, null );
		expect( screen.queryByRole( 'button', { name: 'View options' } ) ).not.toBeInTheDocument();
		unmount();

		disable( 'reader/views' );
		renderMenu();
		expect( screen.queryByRole( 'button', { name: 'View options' } ) ).not.toBeInTheDocument();
		enable( 'reader/views' );
	} );
} );
