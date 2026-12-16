import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { recordTracksEvent } from '../../panel/helpers/stats';
import { resetInbox } from '../../testing-library/reset-inbox';
import { inboxData } from '../inbox-cache';
import NotificationApp from '../index';

vi.mock( '../../panel/helpers/stats', () => ( { recordTracksEvent: vi.fn() } ) );
vi.mock( '../../panel/rest-client', () => ( {
	default: vi.fn( function () {
		return {
			getNote: vi.fn(),
			hasMoreNotes: () => false,
			loadMore: vi.fn(),
			setFilter: vi.fn(),
			setLocale: vi.fn(),
			setVisibility: vi.fn(),
		};
	} ),
} ) );
vi.mock( 'calypso/lib/wp', () => {
	const provider = { req: { get: async () => ( { notes: [], suggestions: [] } ) } };
	return { default: provider };
} );
vi.mock( '../requests', () => ( {
	init: vi.fn(),
	markReadStatus: vi.fn(),
	markPostAsSeen: vi.fn(),
} ) );

const loadNote = ( id: number, label: string ) => {
	inboxData.addNotes( [
		{
			id,
			type: 'comment',
			read: 0,
			noticon: '',
			timestamp: '2026-06-01T00:00:00+00:00',
			title: `${ label } title`,
			subject: [ { text: label, ranges: [], media: [] } ],
			body: [],
		},
	] );
	inboxData.loadedNotes();
};

// Opens a note from the list and returns the pane it opens in. The list stays mounted behind it.
const openNote = async ( user: ReturnType< typeof userEvent.setup >, label: string ) => {
	await user.click( await screen.findByRole( 'button', { name: label } ) );
	const heading = await screen.findByRole( 'heading', { name: `${ label } title` } );
	return within( heading.closest( '.wpnc-app__detail-pane' ) as HTMLElement );
};

describe( 'NotificationApp full view', () => {
	beforeAll( () => {
		Element.prototype.scrollIntoView = () => {};
	} );

	beforeEach( () => {
		resetInbox();
		vi.mocked( recordTracksEvent ).mockClear();
	} );

	it( 'keeps full view hidden when only a navigation handler is supplied', async () => {
		const onOpenFullView = vi.fn();
		loadNote( 801, 'First comment' );
		render( <NotificationApp wpcom={ {} } onOpenFullView={ onOpenFullView } /> );
		await openNote( userEvent.setup(), 'First comment' );
		expect( screen.queryByRole( 'button', { name: 'Open full view' } ) ).not.toBeInTheDocument();
		expect( onOpenFullView ).not.toHaveBeenCalled();
	} );

	it( 'opens the full view on the open note when enabled', async () => {
		const user = userEvent.setup();
		const onOpenFullView = vi.fn();
		loadNote( 801, 'First comment' );
		render(
			<NotificationApp
				wpcom={ {} }
				features={ { fullView: true } }
				onOpenFullView={ onOpenFullView }
			/>
		);
		await openNote( user, 'First comment' );
		await user.click( screen.getByRole( 'button', { name: 'Open full view' } ) );
		expect( onOpenFullView ).toHaveBeenCalledWith( { filterName: 'all', noteId: '801' } );
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_notification_full_view_click', {
			tab: 'all',
			is_note_open: true,
		} );
	} );
} );
