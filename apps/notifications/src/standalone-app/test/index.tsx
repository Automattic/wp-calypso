import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import type { Root } from 'react-dom/client';

type HostMessage = {
	action: string;
	showing?: boolean;
};
type TracksWindow = Window & { _tkq: unknown[][] };

const host = vi.hoisted( () => ( {
	send: ( () => {} ) as ( message: HostMessage ) => void,
	received: [] as string[],
	messages: [] as HostMessage[],
	roots: [] as Root[],
	me: Promise.resolve( { ID: 1, username: 'example' } ),
	get: vi.fn(),
	startup: [] as string[],
	// More unread notes than Mark all as read marks without asking first.
	unreadCount: 21,
	markAllAsRead: vi.fn( async () => {
		const count = host.unreadCount;
		host.unreadCount = 0;
		return { success: true, count };
	} ),
} ) );

vi.mock( 'react-dom/client', async ( importOriginal ) => {
	const client = await importOriginal< typeof import( 'react-dom/client' ) >();
	return {
		...client,
		createRoot: ( ...args: Parameters< typeof client.createRoot > ) => {
			host.startup.push( 'render' );
			const root = client.createRoot( ...args );
			host.roots.push( root );
			return root;
		},
	};
} );

vi.mock( '../../standalone/client', () => ( {
	createClient: async () => ( { req: { get: host.get } } ),
} ) );
vi.mock( '../../standalone/messaging', () => ( {
	receiveMessage: ( receiver: ( message: HostMessage ) => void ) => {
		host.send = ( message ) =>
			window.dispatchEvent( new MessageEvent( 'message', { data: message } ) );
		return ( event: MessageEvent ) => receiver( event.data );
	},
	sendMessage: ( message: HostMessage ) => {
		host.received.push( message.action );
		host.messages.push( message );
	},
} ) );
vi.mock( '../../panel/rest-client', () => ( {
	default: vi.fn( function () {
		return {
			getNote: vi.fn(),
			hasMoreNotes: () => false,
			loadMore: vi.fn(),
			refreshFilteredNotes: vi.fn(),
			refreshNotes: vi.fn(),
			setFilter: vi.fn(),
			setLocale: vi.fn(),
			setVisibility: vi.fn(),
		};
	} ),
} ) );
vi.mock( 'calypso/lib/wp', () => {
	const provider = {
		req: {
			get: async () => ( {
				notes: Array.from( { length: host.unreadCount }, ( _, index ) => ( { id: index + 1 } ) ),
			} ),
			post: host.markAllAsRead,
		},
	};
	return { default: provider };
} );
vi.mock( '../../panel/rest-client/wpcom', () => ( {
	init: vi.fn(),
	markReadStatus: vi.fn(),
	markPostAsSeen: vi.fn(),
	fetchSuggestions: vi.fn(),
} ) );

// Booting a fresh copy of the whole app can take seconds while the rest of the suite runs alongside.
const BOOT_WAIT = { timeout: 15000 };
const TEST_TIMEOUT = 30000;

const tracksQueue = () => {
	const tracksWindow = window as unknown as TracksWindow;
	tracksWindow._tkq = tracksWindow._tkq ?? [];
	return tracksWindow._tkq;
};

const recordedEvents = ( name: string ) =>
	tracksQueue()
		.filter( ( [ command, event ] ) => command === 'recordEvent' && event === name )
		.map( ( [ , , properties ] ) => properties );

// Boots the iframe app with the given `features` in its address, as the host page loads it, with the panel closed.
// The current user loads once `me` resolves, which is at once unless a test holds it back.
const bootApp = async (
	features: string | undefined,
	me: Promise< { ID: number; username: string } > = Promise.resolve( {
		ID: 1,
		username: 'example',
	} )
) => {
	vi.resetModules();
	host.received = [];
	host.messages = [];
	host.me = me;
	host.unreadCount = 21;
	tracksQueue().length = 0;
	window.history.replaceState( {}, '', features === undefined ? '/' : `/?features=${ features }` );
	document.body.innerHTML = '<div class="wpnc__main"></div>';

	const { store } = await import( '../../panel/state' );
	const { default: actions } = await import( '../../panel/state/actions' );
	store.dispatch(
		actions.notes.addNotes( [
			{
				id: 801,
				type: 'comment',
				read: 1,
				noticon: '',
				timestamp: '2026-06-01T00:00:00+00:00',
				title: 'First comment title',
				subject: [ { text: 'First comment', ranges: [], media: [] } ],
				body: [],
			},
		] )
	);
	store.dispatch( actions.ui.loadedNotes() );

	await act( () => import( '../index' ) );
	await waitFor( () => expect( host.received ).toContain( 'iFrameReady' ), BOOT_WAIT );
	return store;
};

const openPanel = async ( ...args: Parameters< typeof bootApp > ) => {
	await bootApp( ...args );
	act( () => host.send( { action: 'togglePanel', showing: true } ) );
	await screen.findByRole( 'button', { name: 'First comment' }, BOOT_WAIT );
};

// Opens the note from the list and returns the pane it opens in.
const openNote = async ( user: ReturnType< typeof userEvent.setup > ) => {
	await user.click( await screen.findByRole( 'button', { name: 'First comment' } ) );
	const heading = await screen.findByRole( 'heading', { name: 'First comment title' } );
	return within( heading.closest( '.wpnc-app__detail-pane' ) as HTMLElement );
};

describe( 'Notifications iframe app', () => {
	beforeAll( () => {
		Element.prototype.scrollIntoView = () => {};
	} );

	beforeEach( () => {
		vi.spyOn( window, 'open' ).mockImplementation( () => null );
		host.startup = [];
		host.get.mockReset().mockImplementation( () => {
			host.startup.push( 'tracks' );
			return host.me;
		} );
	} );

	afterEach( () => {
		// Each test boots a fresh copy of the app, so unmount the last one to drop its document listeners.
		act( () => host.roots.splice( 0 ).forEach( ( root ) => root.unmount() ) );
		vi.restoreAllMocks();
	} );

	it(
		'without host features, enables the three actions and the detailed layout for everyone',
		async () => {
			await openPanel( undefined );
			expect( host.startup ).toEqual( [ 'tracks', 'render' ] );

			const { default: RestClient } = await import( '../../panel/rest-client' );
			expect( RestClient ).toHaveBeenCalledWith( { includeNoteContext: false } );
			expect( screen.getByRole( 'button', { name: 'Open full view' } ) ).toBeVisible();
			expect(
				await screen.findByRole( 'button', { name: 'Mark 21 as read' }, BOOT_WAIT )
			).toBeVisible();
			const note = await openNote( userEvent.setup() );
			expect( note.getByRole( 'button', { name: 'Mark as unread' } ) ).toBeVisible();
		},
		TEST_TIMEOUT
	);

	it.each( [
		'',
		'view-settings',
		'mark-as-unread',
		'full-view,mark-all-as-read',
		'view-settings,full-view,mark-as-unread,mark-all-as-read',
	] )(
		'uses only the host features "%s"',
		async ( features ) => {
			await openPanel( features );
			expect( host.startup ).toEqual( [ 'tracks', 'render' ] );

			const { default: RestClient } = await import( '../../panel/rest-client' );
			expect( RestClient ).toHaveBeenCalledWith( {
				includeNoteContext: features.includes( 'view-settings' ),
			} );
			expect( !! screen.queryByRole( 'button', { name: 'Open full view' } ) ).toBe(
				features.includes( 'full-view' )
			);
			await waitFor( () =>
				expect( !! screen.queryByRole( 'button', { name: 'Mark 21 as read' } ) ).toBe(
					features.includes( 'mark-all-as-read' )
				)
			);
			const note = await openNote( userEvent.setup() );
			expect( !! note.queryByRole( 'button', { name: 'Mark as unread' } ) ).toBe(
				features.includes( 'mark-as-unread' )
			);
		},
		TEST_TIMEOUT
	);

	it(
		'dismisses when clicking outside the panes',
		async () => {
			const user = userEvent.setup();
			await openPanel( 'view-settings' );
			expect( host.messages ).toContainEqual( {
				action: 'iFrameReady',
				supportsPanelInsets: true,
			} );
			expect( document.querySelector( '.wpnc-overlay-backdrop' ) ).not.toBeInTheDocument();
			await openNote( user );
			expect( host.received ).not.toContain( 'panelWidth' );
			await user.click( document.body );
			expect( host.received ).toContain( 'togglePanel' );
		},
		TEST_TIMEOUT
	);

	it(
		'opens confirmation without requesting expansion and keeps the overlay open on cancel',
		async () => {
			const user = userEvent.setup();
			await openPanel( 'view-settings,mark-all-as-read' );
			await user.click( await screen.findByRole( 'button', { name: 'Mark 21 as read' } ) );
			await waitFor( () =>
				expect( host.messages ).toContainEqual( {
					action: 'panelInsets',
					top: 0,
					right: 0,
					bottom: 0,
					left: 0,
				} )
			);
			expect( host.received ).not.toContain( 'panelWidth' );
			await user.click(
				within( screen.getByRole( 'dialog' ) ).getByRole( 'button', { name: 'Cancel' } )
			);
			expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
			expect( host.received ).not.toContain( 'togglePanel' );
			await user.keyboard( '{Escape}' );
			expect( host.received ).toContain( 'togglePanel' );
		},
		TEST_TIMEOUT
	);

	it(
		'tells the bell about new notes before the panel first opens, while it is open and after it closes',
		async () => {
			const store = await bootApp( 'view-settings' );
			const { default: RestClient } = await import( '../../panel/rest-client' );
			expect( RestClient ).toHaveBeenCalledWith( { includeNoteContext: true } );

			const bellMessages = () =>
				host.messages.filter( ( { action } ) => [ 'render', 'renderAllSeen' ].includes( action ) );
			const receiveNotes = ( newNoteCount: number ) => {
				host.messages = [];
				act( () => {
					store.dispatch( { type: 'APP_RENDER_NOTES', newNoteCount, latestType: 'comment' } );
				} );
			};
			const newNotes = { action: 'render', num_new: 2, latest_type: 'comment' };

			receiveNotes( 2 );
			expect( bellMessages() ).toEqual( [ newNotes ] );

			act( () => host.send( { action: 'togglePanel', showing: true } ) );
			await screen.findByRole( 'button', { name: 'First comment' }, BOOT_WAIT );
			receiveNotes( 2 );
			expect( bellMessages() ).toEqual( [ newNotes ] );

			act( () => host.send( { action: 'togglePanel', showing: false } ) );
			receiveNotes( 2 );
			expect( bellMessages() ).toEqual( [ newNotes ] );
			receiveNotes( 0 );
			expect( bellMessages() ).toEqual( [ { action: 'renderAllSeen' } ] );
		},
		TEST_TIMEOUT
	);

	it(
		'unmounts when hidden and reopens with no selected note',
		async () => {
			const user = userEvent.setup();
			await openPanel( '' );
			await openNote( user );
			act( () => host.send( { action: 'togglePanel', showing: false } ) );
			expect( document.querySelector( '.wpnc-app' ) ).not.toBeInTheDocument();
			act( () => host.send( { action: 'togglePanel', showing: true } ) );
			expect( document.querySelector( '.wpnc-app__detail-pane' ) ).not.toHaveClass( 'is-open' );
		},
		TEST_TIMEOUT
	);

	it(
		'opens the full page on the current tab, in a new browser tab and with the panel left open',
		async () => {
			const user = userEvent.setup();
			await openPanel( undefined );

			await user.click( await screen.findByRole( 'button', { name: 'Open full view' } ) );
			expect( window.open ).toHaveBeenLastCalledWith(
				'https://my.wordpress.com/notifications',
				'_blank',
				'noopener'
			);
			expect( host.received ).not.toContain( 'togglePanel' );

			await user.click( screen.getByRole( 'tab', { name: 'Unread' } ) );
			await user.click( screen.getByRole( 'button', { name: 'Open full view' } ) );
			expect( window.open ).toHaveBeenLastCalledWith(
				'https://my.wordpress.com/notifications?filter=unread',
				'_blank',
				'noopener'
			);
			expect( host.received ).not.toContain( 'togglePanel' );
		},
		TEST_TIMEOUT
	);

	it(
		'hands the open note to the full page and leaves the panel open',
		async () => {
			const user = userEvent.setup();
			await openPanel( undefined );

			await openNote( user );
			await user.click( screen.getByRole( 'button', { name: 'Open full view' } ) );

			expect( window.open ).toHaveBeenLastCalledWith(
				'https://my.wordpress.com/notifications?note=801',
				'_blank',
				'noopener'
			);
			expect( host.received ).not.toContain( 'togglePanel' );
		},
		TEST_TIMEOUT
	);

	it(
		'records each opening of the panel once Tracks knows the user, and names the wpcom panel in every event',
		async () => {
			const user = userEvent.setup();
			let loadUser = () => {};
			await openPanel(
				undefined,
				new Promise( ( resolve ) => {
					loadUser = () => resolve( { ID: 1, username: 'example' } );
				} )
			);

			expect( recordedEvents( 'calypso_notification_open' ) ).toEqual( [] );
			loadUser();
			await waitFor( () =>
				expect( recordedEvents( 'calypso_notification_open' ) ).toEqual( [
					{ surface: 'wpcom_panel' },
				] )
			);
			expect( tracksQueue()[ 0 ] ).toEqual( [ 'identifyUser', 1, 'example' ] );

			await user.click( await screen.findByRole( 'button', { name: 'Open full view' } ) );
			expect( recordedEvents( 'calypso_notification_full_view_click' ) ).toEqual( [
				{ surface: 'wpcom_panel', tab: 'all', is_note_open: false },
			] );

			act( () => host.send( { action: 'togglePanel', showing: false } ) );
			await new Promise( ( resolve ) => setTimeout( resolve, 50 ) );
			expect( recordedEvents( 'calypso_notification_open' ) ).toHaveLength( 1 );

			act( () => host.send( { action: 'togglePanel', showing: true } ) );
			await waitFor( () =>
				expect( recordedEvents( 'calypso_notification_open' ) ).toHaveLength( 2 )
			);
		},
		TEST_TIMEOUT
	);

	it(
		'shows "Mark as unread" on the open note',
		async () => {
			const user = userEvent.setup();
			await openPanel( undefined );

			const note = await openNote( user );

			expect( note.getByRole( 'button', { name: 'Mark as unread' } ) ).toBeVisible();
			expect( screen.getByRole( 'button', { name: 'Open full view' } ) ).toBeVisible();
		},
		TEST_TIMEOUT
	);

	it(
		'asks first, and marks them all from the modal without closing the panel',
		async () => {
			const user = userEvent.setup();
			await openPanel( undefined );

			await user.click( await screen.findByRole( 'button', { name: 'Mark 21 as read' } ) );
			const dialog = screen.getByRole( 'dialog' );
			await user.click( within( dialog ).getByRole( 'button', { name: 'Mark all as read' } ) );

			await waitFor( () =>
				expect(
					screen.queryByRole( 'button', { name: /^Mark .* as read$/ } )
				).not.toBeInTheDocument()
			);
			expect( host.markAllAsRead ).toHaveBeenCalledTimes( 1 );
			expect( host.received ).not.toContain( 'togglePanel' );
		},
		TEST_TIMEOUT
	);
} );
