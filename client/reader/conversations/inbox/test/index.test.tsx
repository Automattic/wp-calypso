/**
 * @vitest-environment jsdom
 */
import { readConversationsQuery } from '@automattic/api-queries';
import page from '@automattic/calypso-router';
import { useBreakpoint } from '@automattic/viewport-react';
import { QueryClient } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import { errorNotice } from 'calypso/state/notices/actions';
import { recordReaderTracksEvent } from 'calypso/state/reader/analytics/actions';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { ConversationsInbox } from '..';
import { makeConversation, makeOwnComment } from '../test/helpers';

vi.mock( '@automattic/calypso-router', () => ( {
	__esModule: true,
	default: { show: vi.fn(), replace: vi.fn() },
} ) );

let mockIsNarrow = false;

vi.mock( '@automattic/viewport-react', () => ( {
	useBreakpoint: vi.fn( () => mockIsNarrow ),
} ) );

vi.mock( 'calypso/components/data/document-head', () => ( { default: () => null } ) );

vi.mock( 'calypso/reader/stream/use-selected-post-commands', () => ( {
	useSelectedPostCommands: () => ( { toggleSelectedLike: vi.fn() } ),
} ) );

vi.mock( 'calypso/state/reader/analytics/actions', () => ( {
	recordReaderTracksEvent: vi.fn( () => ( { type: 'READER_TRACKS_EVENT_TEST' } ) ),
} ) );

vi.mock( 'calypso/state/notices/actions', () => ( {
	errorNotice: vi.fn( () => ( { type: 'NOTICE_TEST' } ) ),
} ) );

vi.mock( '../conversation-list', () => ( {
	ConversationList: ( props: {
		items: { key: string; unreadCount: number }[];
		unreadCount: number;
		selectedKey?: string;
		followFocus: boolean;
		onSelect: ( item: { key: string }, source: string ) => void;
		onTabChange: ( tab: string ) => void;
		onSortChange: ( sort: string ) => void;
		onSearchChange: ( search: string ) => void;
		markAllCount: number;
		onMarkAllRead: () => void;
		onDensityChange: ( density: string ) => void;
	} ) => (
		<div>
			<p>Selected: { props.selectedKey ?? 'none' }</p>
			<p>Follows focus: { props.followFocus ? 'yes' : 'no' }</p>
			<p>Unread: { props.unreadCount }</p>
			{ props.markAllCount > 0 && (
				<button onClick={ props.onMarkAllRead }>Mark { props.markAllCount } as read</button>
			) }
			{ props.items.map( ( item ) => (
				<div key={ item.key }>
					<button onClick={ () => props.onSelect( item, 'click' ) }>{ item.key }</button>
					<span>{ `${ item.key }: ${ item.unreadCount } new` }</span>
				</div>
			) ) }
			<button onClick={ () => props.onTabChange( 'yours' ) }>Your comments</button>
			<button onClick={ () => props.onTabChange( 'unread' ) }>Unread</button>
			<button onClick={ () => props.onSortChange( 'most_active' ) }>Most active</button>
			<button onClick={ () => props.onSearchChange( 'cats' ) }>Search</button>
			<button onClick={ () => props.onDensityChange( 'compact' ) }>Compact</button>
		</div>
	),
} ) );

vi.mock( '../conversation-detail', () => ( {
	ConversationDetail: ( props: {
		siteId: number;
		postId: number;
		onPrevious?: () => void;
		onNext?: () => void;
		startingCommentId?: number;
		highlightedCommentIds?: number[];
	} ) => (
		<div>
			<p>Detail: { `${ props.siteId }-${ props.postId }` }</p>
			<p>Start: { props.startingCommentId ?? 'latest' }</p>
			<p>New: { props.highlightedCommentIds?.join( ',' ) || 'none' }</p>
			<button disabled={ ! props.onPrevious } onClick={ props.onPrevious }>
				previous
			</button>
			<button disabled={ ! props.onNext } onClick={ props.onNext }>
				next
			</button>
		</div>
	),
} ) );

const BASE = 'https://public-api.wordpress.com';

const unread = [
	makeConversation( { postId: 100, commentId: 1001, unreadNoteIds: [ 1 ] } ),
	makeConversation( { postId: 200, commentId: 2001, unreadNoteIds: [ 2 ] } ),
];
const conversations = [ ...unread, makeConversation( { postId: 300, commentId: 3001 } ) ];

const notes = [
	{ id: 1, meta: { ids: { site: 10, post: 100, comment: 1001 } } },
	{ id: 2, meta: { ids: { site: 10, post: 200, comment: 2001 } } },
	{ id: 3, read: 0, meta: { ids: { site: 10, post: 400, comment: 41 } } },
];

const conversationsPage = ( items = conversations, nextCursor: string | null = null ) => ( {
	conversations: items,
	next_cursor: nextCursor,
	unread_total: items.filter( ( { unread_note_ids } ) => unread_note_ids.length ).length,
} );

let requests: string[];
const pathOf = ( request: Request ) => {
	const url = new URL( request.url );
	return url.pathname + url.search;
};
let replyConversations: ( uri: string ) => object;
let holdConversations: Promise< void > | undefined;
let markReadStatus: number;
let markReadBodies: { counts: Record< string, number > }[];

let queryClient: QueryClient | undefined;

const renderInbox = (
	props: { siteId?: string; postId?: string } = {},
	staleConversations?: typeof conversations
) => {
	queryClient = new QueryClient( { defaultOptions: { queries: { retry: false } } } );
	if ( staleConversations ) {
		queryClient.setQueryData(
			readConversationsQuery().queryKey,
			{ pages: [ conversationsPage( staleConversations ) ], pageParams: [ undefined ] },
			{ updatedAt: 0 }
		);
	}
	return renderWithProvider( <ConversationsInbox { ...props } />, { queryClient } );
};

// The list loads asynchronously, so wait for a row before acting on it.
const findRow = ( key: string ) => screen.findByRole( 'button', { name: key } );

beforeEach( () => {
	mockIsNarrow = false;
	vi.mocked( page.show ).mockReset();
	vi.mocked( page.replace ).mockReset();
	vi.mocked( recordReaderTracksEvent ).mockClear();
	requests = [];
	replyConversations = () => conversationsPage();
	holdConversations = undefined;
	markReadStatus = 200;
	markReadBodies = [];
	nock( BASE )
		.persist()
		.get( '/wpcom/v2/read/conversations' )
		.query( true )
		.reply( 200, async ( request: Request ) => {
			const uri = pathOf( request );
			requests.push( uri );
			await holdConversations;
			return replyConversations( uri );
		} )
		.get( '/wpcom/v2/read/conversations/comments' )
		.query( true )
		.reply( 200, ( request: Request ) => {
			requests.push( pathOf( request ) );
			return {
				comments: [
					makeOwnComment( { postId: 300, commentId: 31 } ),
					makeOwnComment( { postId: 300, commentId: 32 } ),
					makeOwnComment( { postId: 400, commentId: 41, unreadNoteIds: [ 3 ] } ),
				],
				next_cursor: null,
			};
		} )
		.get( '/rest/v1.1/notifications/' )
		.query( true )
		.reply( 200, { notes } )
		.post( /\/notifications\/read/ )
		.reply( async ( request: Request ) => {
			markReadBodies.push( ( await request.json() ) as ( typeof markReadBodies )[ number ] );
			return [ markReadStatus, {} ];
		} );
} );

afterEach( async () => {
	// A refetch still in flight would otherwise land in the next test's requests.
	const client = queryClient;
	queryClient = undefined;
	if ( client ) {
		await waitFor( () => {
			if ( client.isFetching() ) {
				throw new Error( 'Still fetching' );
			}
		} );
	}
	nock.cleanAll();
} );

const markedNoteIds = () =>
	markReadBodies.map( ( { counts } ) => Object.keys( counts ).map( Number ) );

describe( 'ConversationsInbox', () => {
	it( 'auto-selects the first conversation when the URL has none', async () => {
		renderInbox();

		await waitFor( () =>
			expect( page.replace ).toHaveBeenCalledWith( '/reader/conversations/inbox/10/100' )
		);
	} );

	it( 'moves the focus with the selection only once the reader opens a conversation', async () => {
		const user = userEvent.setup();
		renderInbox();

		await findRow( '10-p-100' );
		await waitFor( () => expect( page.replace ).toHaveBeenCalled() );
		expect( screen.getByText( 'Follows focus: no' ) ).toBeVisible();

		await user.keyboard( 'j' );

		expect( screen.getByText( 'Follows focus: yes' ) ).toBeVisible();
	} );

	it( 'auto-selects the latest conversation once a cached list is refreshed', async () => {
		renderInbox( {}, [ conversations[ 2 ], conversations[ 0 ], conversations[ 1 ] ] );

		await waitFor( () =>
			expect( page.replace ).toHaveBeenCalledWith( '/reader/conversations/inbox/10/100' )
		);
		expect( page.replace ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'selects the conversation from the URL without replacing it', async () => {
		renderInbox( { siteId: '10', postId: '200' } );

		await findRow( '10-p-200' );
		expect( screen.getByText( 'Selected: 10-p-200' ) ).toBeVisible();
		expect( screen.getByText( 'Detail: 10-200' ) ).toBeVisible();
		expect( page.replace ).not.toHaveBeenCalled();
	} );

	it( 'marks the conversation from the URL as read once the list loads', async () => {
		renderInbox( { siteId: '10', postId: '100' } );

		await waitFor( () => expect( markedNoteIds() ).toEqual( [ [ 1 ] ] ) );
	} );

	it( 'marks a conversation as read and navigates to it when opened from the list', async () => {
		const user = userEvent.setup();
		renderInbox( { siteId: '10', postId: '300' } );

		await user.click( await findRow( '10-p-200' ) );

		await waitFor( () => expect( markedNoteIds() ).toEqual( [ [ 2 ] ] ) );
		expect( page.show ).toHaveBeenCalledWith( '/reader/conversations/inbox/10/200' );
	} );

	it( 'does not mark an already-read conversation as read when opened', async () => {
		const user = userEvent.setup();
		renderInbox();

		await user.click( await findRow( '10-p-300' ) );

		expect( page.show ).toHaveBeenCalledWith( '/reader/conversations/inbox/10/300' );
		expect( markedNoteIds() ).toEqual( [] );
	} );

	it( 'shows an error notice when marking as read fails', async () => {
		const user = userEvent.setup();
		markReadStatus = 500;
		renderInbox( { siteId: '10', postId: '100' } );

		await user.click( await findRow( '10-p-200' ) );

		await waitFor( () =>
			expect( errorNotice ).toHaveBeenCalledWith(
				'Couldn’t mark as read. Try again.',
				expect.anything()
			)
		);
	} );

	it( 'does not refetch the list after marking a conversation read', async () => {
		renderInbox( { siteId: '10', postId: '100' } );

		await waitFor( () => expect( markedNoteIds() ).toEqual( [ [ 1 ] ] ) );
		await new Promise( ( resolve ) => setTimeout( resolve, 50 ) );

		expect( requests ).toHaveLength( 1 );
	} );

	it( 'refetches a cached list whose refresh marking a conversation read cancelled', async () => {
		mockIsNarrow = true;
		let release = () => {};
		holdConversations = new Promise( ( resolve ) => ( release = resolve ) );
		const user = userEvent.setup();
		renderInbox( {}, [ conversations[ 1 ] ] );

		await waitFor( () => expect( requests ).toHaveLength( 1 ) );
		await user.click( await findRow( '10-p-200' ) );
		release();

		expect( await findRow( '10-p-100' ) ).toBeVisible();
	} );

	it( 'refetches the list when a conversation has more unread notes than it lists', async () => {
		replyConversations = () =>
			conversationsPage( [
				{
					...makeConversation( { postId: 100, commentId: 1001, unreadNoteIds: [ 1 ] } ),
					unread_count: 60,
				},
			] );
		renderInbox( { siteId: '10', postId: '100' } );

		await waitFor( () => expect( requests ).toHaveLength( 2 ) );
	} );

	it( 'disables the previous button at the start of the list', async () => {
		renderInbox( { siteId: '10', postId: '100' } );

		await findRow( '10-p-100' );
		expect( screen.getByRole( 'button', { name: 'previous' } ) ).toBeDisabled();
		expect( screen.getByRole( 'button', { name: 'next' } ) ).toBeEnabled();
	} );

	it( 'disables the next button at the end of the list', async () => {
		renderInbox( { siteId: '10', postId: '300' } );

		await findRow( '10-p-300' );
		expect( screen.getByRole( 'button', { name: 'previous' } ) ).toBeEnabled();
		expect( screen.getByRole( 'button', { name: 'next' } ) ).toBeDisabled();
	} );

	it( 'opens the previous conversation and marks it as read', async () => {
		const user = userEvent.setup();
		renderInbox( { siteId: '10', postId: '200' } );

		await findRow( '10-p-200' );
		await user.click( screen.getByRole( 'button', { name: 'previous' } ) );

		await waitFor( () => expect( markedNoteIds() ).toEqual( [ [ 2 ], [ 1 ] ] ) );
		expect( page.show ).toHaveBeenCalledWith( '/reader/conversations/inbox/10/100' );
	} );

	it( 'keeps the new comments of an opened conversation after it is marked read', async () => {
		const user = userEvent.setup();
		const { rerender } = renderInbox( { siteId: '10', postId: '100' } );

		await screen.findByText( 'New: 1001' );
		replyConversations = () =>
			conversationsPage(
				conversations.map( ( item ) => ( {
					...item,
					unread_note_ids: [],
					unread_comment_ids: [],
				} ) )
			);
		await user.click( screen.getByRole( 'button', { name: '10-p-200' } ) );
		rerender( <ConversationsInbox siteId="10" postId="200" /> );

		expect( screen.getByText( 'New: 2001' ) ).toBeVisible();

		rerender( <ConversationsInbox siteId="10" postId="100" /> );
		rerender( <ConversationsInbox siteId="10" postId="200" /> );

		expect( screen.getByText( 'New: none' ) ).toBeVisible();
	} );

	it( 'shows the unread conversations the route returns on the Unread tab', async () => {
		const user = userEvent.setup();
		replyConversations = ( uri ) =>
			conversationsPage( uri.includes( 'scope=unread' ) ? [ unread[ 1 ] ] : conversations );
		renderInbox( { siteId: '10', postId: '300' } );

		await findRow( '10-p-300' );
		await user.click( screen.getByRole( 'button', { name: 'Unread' } ) );

		expect( await findRow( '10-p-200' ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: '10-p-100' } ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'button', { name: '10-p-300' } ) ).not.toBeInTheDocument();
		expect( requests.filter( ( uri ) => uri.includes( 'scope=unread' ) ) ).toHaveLength( 1 );

		await user.click( screen.getByRole( 'button', { name: 'Mark 1 as read' } ) );

		await waitFor( () => expect( markedNoteIds() ).toEqual( [ [ 2 ] ] ) );
	} );

	it( 'sends the sort and search to the route', async () => {
		const user = userEvent.setup();
		renderInbox( { siteId: '10', postId: '100' } );

		await findRow( '10-p-100' );
		expect( requests[ 0 ] ).toContain( 'sort=newest' );

		await user.click( screen.getByRole( 'button', { name: 'Most active' } ) );
		await user.click( screen.getByRole( 'button', { name: 'Search' } ) );

		await waitFor( () =>
			expect( requests ).toContainEqual( expect.stringMatching( /sort=most_active.*search=cats/ ) )
		);
	} );

	it( 'keeps loading when a page comes back empty with a cursor', async () => {
		replyConversations = ( uri ) =>
			uri.includes( 'cursor=next' )
				? conversationsPage( [ conversations[ 2 ] ] )
				: conversationsPage( [], 'next' );
		renderInbox( { siteId: '10', postId: '300' } );

		expect( await findRow( '10-p-300' ) ).toBeVisible();
	} );

	it( 'marks a post only Your comments lists read and clears its count and the badge', async () => {
		const user = userEvent.setup();
		// The total counts post 400, which All hasn't paged to.
		replyConversations = () => ( { ...conversationsPage(), unread_total: 3 } );
		renderInbox( { siteId: '10', postId: '300' } );

		await findRow( '10-p-300' );
		expect( screen.getByText( 'Unread: 3' ) ).toBeVisible();
		await user.click( screen.getByRole( 'button', { name: 'Your comments' } ) );
		await findRow( '10-p-400' );
		expect( screen.getByText( '10-p-400: 1 new' ) ).toBeVisible();

		await user.click( screen.getByRole( 'button', { name: '10-p-400' } ) );

		await waitFor( () => expect( markedNoteIds() ).toEqual( [ [ 3 ] ] ) );
		expect( screen.getByText( '10-p-400: 0 new' ) ).toBeVisible();
		expect( screen.getByText( 'Unread: 2' ) ).toBeVisible();
	} );

	it( 'lists each post once on Your comments and opens it at your latest comment', async () => {
		const user = userEvent.setup();
		const { rerender } = renderInbox( { siteId: '10', postId: '100' } );

		await findRow( '10-p-100' );
		await user.click( screen.getByRole( 'button', { name: 'Your comments' } ) );
		await user.click( await findRow( '10-p-300' ) );

		expect( screen.getAllByRole( 'button', { name: /^10-p-300/ } ) ).toHaveLength( 1 );
		expect( page.show ).toHaveBeenCalledWith( '/reader/conversations/inbox/10/300' );

		rerender( <ConversationsInbox siteId="10" postId="300" /> );

		expect( screen.getByText( 'Selected: 10-p-300' ) ).toBeVisible();
		expect( screen.getByText( 'Start: 32' ) ).toBeVisible();
	} );

	describe( 'on narrow screens', () => {
		beforeEach( () => {
			mockIsNarrow = true;
		} );

		it( 'switches to a single pane before the detail pane gets cramped', () => {
			renderInbox();

			expect( useBreakpoint ).toHaveBeenCalledWith( '<1180px' );
		} );

		it( 'shows only the list and does not pick a conversation when the URL has none', async () => {
			renderInbox();

			await findRow( '10-p-100' );
			expect( screen.queryByText( /^Detail:/ ) ).not.toBeInTheDocument();
			expect( page.replace ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'Tracks', () => {
		const tracked = ( name: string ) =>
			vi
				.mocked( recordReaderTracksEvent )
				.mock.calls.filter( ( [ eventName ] ) => eventName === name )
				.map( ( [ , properties ] ) => properties );

		it( 'records one view per visit, not per conversation', () => {
			const { rerender } = renderInbox( { siteId: '10', postId: '100' } );
			rerender( <ConversationsInbox siteId="10" postId="200" /> );

			expect( tracked( 'calypso_reader_conversations_inbox_viewed' ) ).toHaveLength( 1 );
		} );

		it( 'marks the open conversation as read without recording another open', async () => {
			const user = userEvent.setup();
			renderInbox( { siteId: '10', postId: '100' } );

			await user.click( await findRow( '10-p-100' ) );

			await waitFor( () => expect( markedNoteIds() ).toEqual( [ [ 1 ] ] ) );
			expect( page.show ).not.toHaveBeenCalled();
			expect( tracked( 'calypso_reader_conversations_inbox_conversation_opened' ) ).toEqual( [] );
		} );

		it( 'does not record an open for the conversation picked automatically', async () => {
			renderInbox();

			await waitFor( () => expect( page.replace ).toHaveBeenCalled() );
			expect( tracked( 'calypso_reader_conversations_inbox_conversation_opened' ) ).toEqual( [] );
		} );

		it( 'records a conversation opened from the list', async () => {
			const user = userEvent.setup();
			renderInbox( { siteId: '10', postId: '100' } );

			await user.click( await findRow( '10-p-200' ) );

			expect( tracked( 'calypso_reader_conversations_inbox_conversation_opened' ) ).toEqual( [
				{ source: 'click', unread_count: 1 },
			] );
		} );

		it( 'records a conversation opened with the next button', async () => {
			const user = userEvent.setup();
			renderInbox( { siteId: '10', postId: '200' } );

			await findRow( '10-p-200' );
			await user.click( screen.getByRole( 'button', { name: 'next' } ) );

			expect( tracked( 'calypso_reader_conversations_inbox_conversation_opened' ) ).toEqual( [
				{ source: 'button', unread_count: 0 },
			] );
		} );

		it( 'records a conversation opened with a shortcut', async () => {
			const user = userEvent.setup();
			renderInbox( { siteId: '10', postId: '100' } );

			await findRow( '10-p-100' );
			await user.keyboard( 'j' );

			expect( tracked( 'calypso_reader_conversations_inbox_conversation_opened' ) ).toEqual( [
				{ source: 'shortcut', unread_count: 1 },
			] );
		} );

		it( 'marks every loaded unread note as read in one call and records the count', async () => {
			const user = userEvent.setup();
			renderInbox( { siteId: '10', postId: '300' } );

			await findRow( '10-p-300' );
			await user.click( screen.getByRole( 'button', { name: 'Mark 2 as read' } ) );

			await waitFor( () => expect( markedNoteIds() ).toEqual( [ [ 1, 2 ] ] ) );
			expect( tracked( 'calypso_reader_conversations_inbox_marked_all_read' ) ).toEqual( [
				{ count: 2 },
			] );
		} );

		it( 'records the tab picked and how', async () => {
			const user = userEvent.setup();
			renderInbox( { siteId: '10', postId: '100' } );

			await user.click( screen.getByRole( 'button', { name: 'Your comments' } ) );
			await user.keyboard( 'u' );
			await user.keyboard( 'c' );

			expect( tracked( 'calypso_reader_conversations_inbox_tab_selected' ) ).toEqual( [
				{ tab: 'yours', source: 'click' },
				{ tab: 'unread', source: 'shortcut' },
				{ tab: 'yours', source: 'shortcut' },
			] );
		} );

		it( 'saves and records the density picked', async () => {
			const user = userEvent.setup();
			const scope = nock( BASE )
				.post( '/rest/v1.1/me/preferences', {
					calypso_preferences: { reader_conversations_inbox_density: 'compact' },
				} )
				.reply( 200, { calypso_preferences: {} } );
			renderInbox( { siteId: '10', postId: '100' } );

			await user.click( screen.getByRole( 'button', { name: 'Compact' } ) );

			expect( tracked( 'calypso_reader_conversations_inbox_density_changed' ) ).toEqual( [
				{ density: 'compact' },
			] );
			await waitFor( () => expect( scope.isDone() ).toBe( true ) );
		} );

		it( 'does not record picking the tab that is already open', async () => {
			const user = userEvent.setup();
			renderInbox( { siteId: '10', postId: '100' } );

			await user.keyboard( 'a' );

			expect( tracked( 'calypso_reader_conversations_inbox_tab_selected' ) ).toEqual( [] );
		} );
	} );
} );
