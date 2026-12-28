/**
 * @vitest-environment jsdom
 */
import { disable, enable } from '@automattic/calypso-config';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { Provider } from 'react-redux';
import { type Action, applyMiddleware, createStore } from 'redux';
import { thunk as thunkMiddleware } from 'redux-thunk';
import { type Mock, vi } from 'vitest';
import { createPostCacheMiddleware } from 'calypso/reader/data/post/middleware';
import { useSavePost } from 'calypso/reader/data/saved-posts';
import { INITIAL_FETCH, PER_POLL } from 'calypso/reader/data/stream';
import { READER_VIEW_STREAM } from 'calypso/state/reader-ui/action-types';
import SavedPostsStream from '../main';
import type { ReactNode } from 'react';

vi.mock( 'calypso/reader/stream/post-lifecycle', () => ( {
	default: function PostLifecycle( { postKey }: { postKey: { postId: number } } ) {
		return <div data-testid={ `post-${ postKey.postId }` } />;
	},
} ) );
vi.mock( 'calypso/reader/stream/post-placeholder', () => ( {
	default: function PostPlaceholder() {
		return <div data-testid="post-placeholder" />;
	},
} ) );
vi.mock( 'calypso/reader/components/reader-main', () => ( {
	default: function ReaderMain( { children }: { children: ReactNode } ) {
		return <div>{ children }</div>;
	},
} ) );
vi.mock( 'calypso/lib/with-dimensions', () => ( {
	default: ( Component: React.ComponentType ) => Component,
} ) );
vi.mock( 'calypso/components/infinite-list', () => ( {
	default: function InfiniteList( {
		items,
		renderItem,
	}: {
		items: Array< { postId: number } >;
		renderItem: ( item: { postId: number }, idx: number ) => ReactNode;
	} ) {
		return (
			<div>
				{ items.map( ( item, idx ) => (
					<div key={ item.postId }>{ renderItem( item, idx ) }</div>
				) ) }
			</div>
		);
	},
} ) );
vi.mock( '@automattic/calypso-router', () => {
	const fn = vi.fn() as Mock & { replace: Mock; show: Mock };
	fn.replace = vi.fn();
	fn.show = vi.fn();
	return { __esModule: true, default: fn };
} );

const BASE = 'https://public-api.wordpress.com';
const SAVED_PATH = '/rest/v1.2/read/saved';

const state = {
	ui: { language: { localeSlug: 'en' }, isNotificationsOpen: false },
	documentHead: { unreadCount: 0 },
	currentUser: { id: 1, user: { ID: 1, primary_blog: null } },
	readerUi: { sidebar: { selectedRecentSite: null } },
	reader: {
		feeds: { items: {} },
		siteBlocks: { items: {} },
		sites: { items: {} },
		posts: { items: {} },
		streams: {},
	},
};

function savedPost( id: number ) {
	return {
		ID: id,
		site_ID: 100,
		URL: `https://example.com/post-${ id }`,
		date_saved: `2026-10-${ String( id ).padStart( 2, '0' ) }T00:00:00+00:00`,
	};
}

// The stream's first page and the poll for new posts hit the same path, told
// apart by the page size they ask for.
function mockSavedEndpoint(
	posts: ReturnType< typeof savedPost >[],
	number = INITIAL_FETCH,
	order?: string,
	orderBy = 'date'
) {
	return nock( BASE )
		.get( SAVED_PATH )
		.query(
			( query ) =>
				query.number === String( number ) && query.order === order && query.orderBy === orderBy
		)
		.reply( 200, { posts, number: posts.length, found: posts.length, date_range: {} } );
}

function renderSavedStream( stateOverride = {} ) {
	const queryClient = new QueryClient( { defaultOptions: { queries: { retry: false } } } );
	const dispatched: unknown[] = [];
	const store = createStore(
		( s, action ) => {
			dispatched.push( action );
			return s;
		},
		{ ...state, ...stateOverride },
		applyMiddleware(
			thunkMiddleware,
			createPostCacheMiddleware( () => queryClient )
		)
	);
	const wrapper = ( { children }: { children: ReactNode } ) => (
		<QueryClientProvider client={ queryClient }>
			<Provider store={ store }>{ children }</Provider>
		</QueryClientProvider>
	);
	const { unmount } = render( <SavedPostsStream streamKey="saved" trackScrollPage={ vi.fn() } />, {
		wrapper,
	} );
	return { wrapper, unmount, dispatched };
}

const originalScrollTo = window.scrollTo;

beforeAll( () => {
	Object.defineProperty( window, 'scrollTo', { writable: true, value: vi.fn() } );
} );

afterAll( () => {
	Object.defineProperty( window, 'scrollTo', { writable: true, value: originalScrollTo } );
} );

afterEach( () => {
	nock.cleanAll();
	window.localStorage.clear();
} );

describe( 'SavedPostsStream', () => {
	beforeEach( () => disable( 'reader/views' ) );
	afterEach( () => enable( 'reader/views' ) );

	it( 'renders the saved posts under the Saved header', async () => {
		mockSavedEndpoint( [ savedPost( 2 ), savedPost( 1 ) ] );

		renderSavedStream();

		await waitFor( () => expect( screen.getByTestId( 'post-2' ) ).toBeVisible() );
		expect( screen.getByTestId( 'post-1' ) ).toBeVisible();
		expect( screen.getByRole( 'heading', { name: 'Saved' } ) ).toBeVisible();
	} );

	it( 'lists the oldest save first when sorted that way', async () => {
		const user = userEvent.setup();
		mockSavedEndpoint( [ savedPost( 2 ), savedPost( 1 ) ] );
		const { dispatched } = renderSavedStream();
		await waitFor( () => expect( screen.getByTestId( 'post-2' ) ).toBeVisible() );

		const oldestFirst = mockSavedEndpoint(
			[ savedPost( 1 ), savedPost( 3 ) ],
			INITIAL_FETCH,
			'ASC'
		);
		await user.click( screen.getByRole( 'button', { name: 'Sort: Recently saved' } ) );
		await user.click( screen.getByRole( 'menuitemradio', { name: 'Oldest saved' } ) );

		await waitFor( () => expect( screen.getByTestId( 'post-3' ) ).toBeVisible() );
		expect( oldestFirst.isDone() ).toBe( true );
		expect( screen.queryByTestId( 'post-2' ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'button', { name: 'Sort: Oldest saved' } ) ).toBeVisible();
		// Full post navigation follows the last viewed stream.
		expect(
			dispatched.findLast( ( action ) => ( action as Action ).type === READER_VIEW_STREAM )
		).toMatchObject( { streamKey: 'saved:oldest' } );
	} );

	it( 'lists the most recently published post first when sorted that way', async () => {
		const user = userEvent.setup();
		mockSavedEndpoint( [ savedPost( 2 ), savedPost( 1 ) ] );
		renderSavedStream();
		await waitFor( () => expect( screen.getByTestId( 'post-2' ) ).toBeVisible() );

		const byPublishDate = mockSavedEndpoint(
			[ savedPost( 3 ), savedPost( 1 ) ],
			INITIAL_FETCH,
			undefined,
			'date_published'
		);
		await user.click( screen.getByRole( 'button', { name: 'Sort: Recently saved' } ) );
		await user.click( screen.getByRole( 'menuitemradio', { name: 'Recently published' } ) );

		await waitFor( () => expect( screen.getByTestId( 'post-3' ) ).toBeVisible() );
		expect( byPublishDate.isDone() ).toBe( true );
		expect( screen.queryByTestId( 'post-2' ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'button', { name: 'Sort: Recently published' } ) ).toBeVisible();
	} );

	it( 'keeps the chosen sort the next time Saved opens', async () => {
		const user = userEvent.setup();
		mockSavedEndpoint( [ savedPost( 2 ), savedPost( 1 ) ] );
		const { unmount } = renderSavedStream();
		await waitFor( () => expect( screen.getByTestId( 'post-2' ) ).toBeVisible() );
		mockSavedEndpoint( [ savedPost( 1 ), savedPost( 2 ) ], INITIAL_FETCH, 'ASC' );
		await user.click( screen.getByRole( 'button', { name: 'Sort: Recently saved' } ) );
		await user.click( screen.getByRole( 'menuitemradio', { name: 'Oldest saved' } ) );
		await waitFor( () => expect( screen.getByTestId( 'post-1' ) ).toBeVisible() );
		unmount();

		const oldestFirst = mockSavedEndpoint( [ savedPost( 1 ) ], INITIAL_FETCH, 'ASC' );
		renderSavedStream();

		await waitFor( () => expect( screen.getByTestId( 'post-1' ) ).toBeVisible() );
		expect( oldestFirst.isDone() ).toBe( true );
		expect( screen.getByRole( 'button', { name: 'Sort: Oldest saved' } ) ).toBeVisible();
	} );

	it( 'opens on the oldest published post when that sort was kept', async () => {
		window.localStorage.setItem( 'reader_saved_sort', 'saved:oldest-published' );
		const oldestPublished = mockSavedEndpoint(
			[ savedPost( 1 ) ],
			INITIAL_FETCH,
			'ASC',
			'date_published'
		);

		renderSavedStream();

		await waitFor( () => expect( screen.getByTestId( 'post-1' ) ).toBeVisible() );
		expect( oldestPublished.isDone() ).toBe( true );
		expect( screen.getByRole( 'button', { name: 'Sort: Oldest published' } ) ).toBeVisible();
	} );

	it( 'ignores a stored sort it does not recognise', async () => {
		window.localStorage.setItem( 'reader_saved_sort', 'saved:bogus' );
		const newestFirst = mockSavedEndpoint( [ savedPost( 2 ) ] );

		renderSavedStream();

		await waitFor( () => expect( screen.getByTestId( 'post-2' ) ).toBeVisible() );
		expect( newestFirst.isDone() ).toBe( true );
		expect( screen.getByRole( 'button', { name: 'Sort: Recently saved' } ) ).toBeVisible();
	} );

	it( 'shows the empty state when nothing is saved', async () => {
		mockSavedEndpoint( [] );

		renderSavedStream();

		await waitFor( () => expect( screen.getByText( 'No saved posts yet' ) ).toBeVisible() );
	} );

	it( 'removes an unsaved post and does not offer it back as a new post', async () => {
		mockSavedEndpoint( [ savedPost( 2 ), savedPost( 1 ) ] );
		const poll = mockSavedEndpoint( [ savedPost( 2 ), savedPost( 1 ) ], PER_POLL );
		const { wrapper } = renderSavedStream();
		await waitFor( () => expect( screen.getByTestId( 'post-2' ) ).toBeVisible() );

		const unsave = nock( BASE )
			.post( '/wpcom/v2/read/saved/delete', { blog_id: 100, post_id: 2, source: 'reader-web' } )
			.reply( 200, { saved: false, key: { blog_id: 100, post_id: 2 }, total: 1 } );
		const refetch = mockSavedEndpoint( [ savedPost( 1 ) ] );
		const { result } = renderHook( () => useSavePost(), { wrapper } );

		act( () => result.current.unsavePost( savedPost( 2 ) ) );

		await waitFor( () => expect( screen.queryByTestId( 'post-2' ) ).not.toBeInTheDocument() );
		expect( unsave.isDone() ).toBe( true );
		expect( refetch.isDone() ).toBe( true );
		expect( screen.getByTestId( 'post-1' ) ).toBeVisible();
		expect( poll.isDone() ).toBe( false );

		const updateNotice = screen.getByRole( 'button', { name: /new post/ } );
		expect( updateNotice ).not.toHaveClass( 'is-active' );
		await userEvent.setup().click( updateNotice );
		expect( screen.queryByTestId( 'post-2' ) ).not.toBeInTheDocument();
	} );
} );

describe( 'SavedPostsStream with the new views', () => {
	it( 'sorts from the view menu, which keeps the focus and the selected view', async () => {
		const user = userEvent.setup();
		mockSavedEndpoint( [ savedPost( 2 ), savedPost( 1 ) ] );
		renderSavedStream( { preferences: { remoteValues: { reader_view: 'full-post' } } } );
		await waitFor( () => expect( screen.getByTestId( 'post-2' ) ).toBeVisible() );
		expect( screen.queryByRole( 'button', { name: /^Sort/ } ) ).not.toBeInTheDocument();

		const checked = () =>
			screen.getAllByRole( 'menuitemradio', { checked: true } ).map( ( item ) => item.textContent );
		await user.click( screen.getByRole( 'button', { name: 'View options' } ) );
		expect( screen.getByRole( 'group', { name: 'View' } ) ).toBeInTheDocument();
		expect( screen.getByRole( 'group', { name: 'Sort' } ) ).toBeInTheDocument();
		expect( checked() ).toEqual( [ 'Full post', 'Recently saved' ] );

		mockSavedEndpoint( [ savedPost( 1 ), savedPost( 3 ) ], INITIAL_FETCH, 'ASC' );
		await user.click( screen.getByRole( 'menuitemradio', { name: 'Oldest saved' } ) );
		await waitFor( () => expect( screen.getByTestId( 'post-3' ) ).toBeVisible() );
		expect( screen.queryByTestId( 'post-2' ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'button', { name: 'View options' } ) ).toHaveFocus();

		await user.click( screen.getByRole( 'button', { name: 'View options' } ) );
		expect( checked() ).toEqual( [ 'Full post', 'Oldest saved' ] );
	} );
} );
