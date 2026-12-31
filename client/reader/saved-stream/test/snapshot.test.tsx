/**
 * @vitest-environment jsdom
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { Provider } from 'react-redux';
import { applyMiddleware, createStore } from 'redux';
import { thunk as thunkMiddleware } from 'redux-thunk';
import { type Mock, type MockInstance, vi } from 'vitest';
import { createPostCacheMiddleware } from 'calypso/reader/data/post/middleware';
import { INITIAL_FETCH } from 'calypso/reader/data/stream';
import SavedPostsStream from '../main';
import type { ReactNode } from 'react';

vi.mock( 'calypso/reader/components/reader-main', () => ( {
	default: function ReaderMain( { children }: { children: ReactNode } ) {
		return <div>{ children }</div>;
	},
} ) );
vi.mock( 'calypso/lib/with-dimensions', () => ( {
	default: ( Component: React.ComponentType ) => Component,
} ) );
vi.mock( 'calypso/components/infinite-list', async () => {
	const { forwardRef, useImperativeHandle, useRef } =
		await vi.importActual< typeof import( 'react' ) >( 'react' );
	return {
		default: forwardRef( function InfiniteList(
			{
				items,
				renderItem,
			}: {
				items: unknown[];
				renderItem: ( item: unknown, idx: number ) => ReactNode;
			},
			ref: React.Ref< unknown >
		) {
			const node = useRef( null );
			const itemsRef = useRef( items );
			itemsRef.current = items;
			useImperativeHandle(
				ref,
				() => ( {
					getDOMNode: () => node.current,
					getVisibleItemIndexes: () =>
						itemsRef.current.map( ( _item: unknown, index: number ) => ( {
							index,
							bounds: { top: 1 + index },
						} ) ),
				} ),
				[]
			);
			return <div ref={ node }>{ items.map( ( item, idx ) => renderItem( item, idx ) ) }</div>;
		} ),
	};
} );
vi.mock( '@automattic/calypso-router', () => {
	const fn = vi.fn() as Mock & { replace: Mock; show: Mock };
	fn.replace = vi.fn();
	fn.show = vi.fn();
	return { __esModule: true, default: fn };
} );

const BASE = 'https://public-api.wordpress.com';
const SAVED_PATH = '/rest/v1.2/read/saved';
const SOURCE = 'reader-web';

const state = {
	ui: { language: { localeSlug: 'en' }, isNotificationsOpen: false },
	documentHead: { unreadCount: 0 },
	currentUser: { id: 1, user: { ID: 1, primary_blog: null } },
	readerUi: { sidebar: { selectedRecentSite: null }, cardExpansions: {} },
	reader: {
		feeds: { items: {} },
		siteBlocks: { items: {} },
		sites: { items: {} },
		posts: { items: {} },
		streams: {},
	},
};

const compactState = { preferences: { remoteValues: { reader_view: 'compact' } } };

// What `/read/saved` returns for a page saved from the Chrome extension: its
// `ID` is the save's row ID, and there's no site, feed or feed item.
const URL_SAVE = {
	ID: 64089,
	site_ID: 0,
	feed_ID: 0,
	is_external: true,
	global_ID: 'url-save-64089',
	URL: 'https://harvardlawreview.org/blog/2026/09/a-case-for-limited-first-amendment-protections-for-ai-outputs',
	title: 'A Case for Limited First Amendment Protections for AI Outputs',
	excerpt: 'Why AI outputs deserve only limited protection.',
	featured_image: 'https://i0.wp.com/harvardlawreview.org/logo.png',
	site_name: 'Harvard Law Review',
	site_URL: '',
	author: { name: 'Harvard Law Review' },
	date: '',
	date_saved: '2026-10-30T12:00:00+00:00',
};

// A feed item Feedbag has since deleted: same shape, keyed by its feed item ID.
// Its `ID` matches the URL save's on purpose, so the two must not collide.
const PRUNED_FEED_ITEM = {
	ID: 64089,
	feed_item_ID: 64089,
	site_ID: 0,
	feed_ID: 0,
	is_external: true,
	global_ID: 'feed-item-64089',
	URL: 'https://example.com/blog/a-deleted-post',
	title: 'A deleted feed post',
	excerpt: 'This post is gone from the feed.',
	site_name: 'Example Blog',
	site_URL: 'https://example.com',
	author: { name: 'Jane Writer' },
	date: '2026-09-01T00:00:00+00:00',
	date_saved: '2026-10-29T12:00:00+00:00',
};

// A YouTube video saved by URL.
const YOUTUBE_SAVE = {
	...URL_SAVE,
	ID: 64090,
	global_ID: 'url-save-64090',
	URL: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
	title: 'A saved video',
	featured_image: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
};

const SAVED_KEYS = {
	keys: [
		{ url: URL_SAVE.URL, id: 2, date_saved: URL_SAVE.date_saved },
		{
			feed_item_id: 64089,
			url: PRUNED_FEED_ITEM.URL,
			id: 1,
			date_saved: PRUNED_FEED_ITEM.date_saved,
		},
	],
	total: 2,
};

function mockSavedEndpoint( posts: object[] ) {
	return nock( BASE )
		.get( SAVED_PATH )
		.query( ( query ) => query.number === String( INITIAL_FETCH ) )
		.reply( 200, { posts, number: posts.length, found: posts.length, date_range: {} } );
}

const dispatched: unknown[] = [];

function renderSavedStream( stateOverride = {} ) {
	const queryClient = new QueryClient( { defaultOptions: { queries: { retry: false } } } );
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
	render(
		<QueryClientProvider client={ queryClient }>
			<Provider store={ store }>
				<SavedPostsStream streamKey="saved" trackScrollPage={ vi.fn() } />
			</Provider>
		</QueryClientProvider>
	);
}

// In the Compact view, the link's name also says that it opens in a new tab.
const startsWith = ( title: string ) => ( name: string ) => name.startsWith( title );

/**
 * Renders the Saved stream with these posts and resolves with the title link
 * of the first one once its card is on screen.
 */
function renderSnapshots( posts: Array< { title: string } >, stateOverride = {} ) {
	mockSavedEndpoint( posts );
	renderSavedStream( stateOverride );
	return screen.findByRole( 'link', { name: startsWith( posts[ 0 ].title ) } );
}

const getCard = ( title: string ) =>
	screen.getByRole( 'link', { name: startsWith( title ) } ).closest( 'article' ) as HTMLElement;

async function getEnabledSaveButton( title: string ) {
	const saveButton = getCard( title ).querySelector( '.reader-save-button' ) as HTMLElement;
	await waitFor( () => expect( saveButton ).not.toBeDisabled() );
	return saveButton;
}

/**
 * Selects the first card with `j` and resolves once its title link has focus.
 */
async function selectFirstCard( user: ReturnType< typeof userEvent.setup >, title: HTMLElement ) {
	await user.keyboard( 'j' );
	await waitFor( () => expect( title ).toHaveFocus() );
}

const unmatchedPaths: string[] = [];
const recordUnmatched = ( request: Request ) =>
	unmatchedPaths.push( new URL( request.url ).pathname );
const originalScrollTo = window.scrollTo;
let windowOpen: MockInstance;

beforeAll( () => {
	Object.defineProperty( window, 'scrollTo', { writable: true, value: vi.fn() } );
} );

afterAll( () => {
	Object.defineProperty( window, 'scrollTo', { writable: true, value: originalScrollTo } );
} );

beforeEach( () => {
	unmatchedPaths.length = 0;
	dispatched.length = 0;
	nock.emitter.on( 'no match', recordUnmatched );
	windowOpen = vi.spyOn( window, 'open' ).mockImplementation( () => null );
	nock( BASE ).get( '/wpcom/v2/read/saved/keys' ).query( true ).reply( 200, SAVED_KEYS ).persist();
} );

afterEach( () => {
	nock.emitter.removeListener( 'no match', recordUnmatched );
	windowOpen.mockRestore();
	nock.cleanAll();
} );

describe( 'SavedPostsStream with saved snapshots', () => {
	it( 'renders a URL save and a deleted feed item from the stream data', async () => {
		await renderSnapshots( [ URL_SAVE, PRUNED_FEED_ITEM ] );

		const urlCard = getCard( URL_SAVE.title );
		expect( urlCard ).toHaveTextContent( URL_SAVE.excerpt );
		expect( within( urlCard ).getByText( 'Harvard Law Review' ) ).toBeVisible();
		expect( within( urlCard ).getByText( 'Saved Oct 30, 2026' ) ).toBeVisible();
		// No site URL, so the site name isn't a link.
		expect( screen.queryByRole( 'link', { name: URL_SAVE.site_name } ) ).not.toBeInTheDocument();

		const prunedCard = getCard( PRUNED_FEED_ITEM.title );
		expect( prunedCard ).toHaveTextContent( 'Jane Writer·Saved Oct 29, 2026' );
		expect( screen.getByRole( 'link', { name: 'Example Blog' } ) ).toHaveAttribute(
			'href',
			'https://example.com'
		);

		expect( screen.queryByTestId( 'post-placeholder' ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'button', { name: /like/i } ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'button', { name: /comment/i } ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'button', { name: /reblog/i } ) ).not.toBeInTheDocument();
		expect( unmatchedPaths.filter( ( path ) => /\/read\/(feed|sites)\//.test( path ) ) ).toEqual(
			[]
		);
	} );

	it( 'shows only a headline that can be unsaved in the Compact view', async () => {
		const title = await renderSnapshots( [ URL_SAVE, PRUNED_FEED_ITEM ], compactState );

		expect( title ).toHaveAttribute( 'href', URL_SAVE.URL );
		expect( title ).toHaveAttribute( 'target', '_blank' );
		expect( screen.queryByText( URL_SAVE.excerpt ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'img', { name: 'Featured image' } ) ).not.toBeInTheDocument();
		// It has no publish date, so it shows when it was saved.
		expect( within( getCard( URL_SAVE.title ) ).getByRole( 'time' ) ).toHaveAttribute(
			'datetime',
			URL_SAVE.date_saved
		);
		expect( getCard( PRUNED_FEED_ITEM.title ) ).toHaveTextContent(
			'A deleted feed post (opens in a new tab)Jane Writer / Example Blog'
		);
	} );

	it( 'unsaves from the menu in the Compact view, and says so if that fails', async () => {
		await renderSnapshots( [ URL_SAVE, PRUNED_FEED_ITEM ], compactState );
		const user = userEvent.setup();
		const unsaveFromMenu = async () => {
			await user.click(
				within( getCard( URL_SAVE.title ) ).getByRole( 'button', { name: 'Toggle menu' } )
			);
			const item = await screen.findByRole( 'menuitem', { name: 'Unsave' } );
			await waitFor( () => expect( item ).toBeEnabled() );
			await user.click( item );
		};
		const mockUnsave = ( status: number ) =>
			nock( BASE )
				.post( '/wpcom/v2/read/saved/delete', { url: URL_SAVE.URL, source: SOURCE } )
				.reply( status, { saved: false, key: { url: URL_SAVE.URL }, total: 1 } );

		mockUnsave( 500 );
		mockSavedEndpoint( [ URL_SAVE, PRUNED_FEED_ITEM ] );
		await unsaveFromMenu();
		await waitFor( () =>
			expect( dispatched ).toContainEqual(
				expect.objectContaining( { notice: expect.objectContaining( { status: 'is-error' } ) } )
			)
		);
		nock.cleanAll();

		mockUnsave( 200 );
		mockSavedEndpoint( [ PRUNED_FEED_ITEM ] );
		await unsaveFromMenu();
		await waitFor( () =>
			expect(
				screen.queryByRole( 'link', { name: startsWith( URL_SAVE.title ) } )
			).not.toBeInTheDocument()
		);
		expect(
			screen.getByRole( 'link', { name: startsWith( PRUNED_FEED_ITEM.title ) } )
		).toBeVisible();
	} );

	it( "shows the site's icon, or the globe when the save has none", async () => {
		const withIcon = {
			...URL_SAVE,
			site_icon_url: 'https://i0.wp.com/harvardlawreview.org/apple-touch-icon.png',
		};
		await renderSnapshots( [ withIcon, PRUNED_FEED_ITEM ] );

		const icon = getCard( withIcon.title ).querySelector( '.site-icon__img' );
		expect( icon ).toBeVisible();
		expect( icon ).toHaveAttribute(
			'src',
			expect.stringContaining( 'harvardlawreview.org/apple-touch-icon.png' )
		);
		expect( getCard( PRUNED_FEED_ITEM.title ).querySelector( '.site-icon' ) ).toHaveClass(
			'is-blank'
		);
	} );

	it( 'shows a save as saved before the saved keys include it', async () => {
		nock.cleanAll();
		nock( BASE )
			.get( '/wpcom/v2/read/saved/keys' )
			.query( true )
			.reply( 200, { keys: [], total: 0 } );

		await renderSnapshots( [ URL_SAVE, PRUNED_FEED_ITEM ] );

		for ( const { title } of [ URL_SAVE, PRUNED_FEED_ITEM ] ) {
			expect(
				await within( getCard( title ) ).findByRole( 'button', { name: 'Saved' } )
			).toBeVisible();
		}
	} );

	it( 'opens the saved page in a new tab when the card is clicked', async () => {
		const title = await renderSnapshots( [ URL_SAVE ] );
		expect( title ).toHaveAttribute( 'href', URL_SAVE.URL );
		expect( title ).toHaveAttribute( 'target', '_blank' );

		await userEvent.setup().click( screen.getByText( URL_SAVE.excerpt ) );

		expect( windowOpen ).toHaveBeenCalledWith( URL_SAVE.URL, '_blank', 'noopener,noreferrer' );
	} );

	it( 'embeds a saved YouTube video in the card in place of its image', async () => {
		await renderSnapshots( [ YOUTUBE_SAVE, URL_SAVE ] );
		const card = getCard( YOUTUBE_SAVE.title );

		expect( within( card ).getByTitle( YOUTUBE_SAVE.title ) ).toHaveAttribute(
			'src',
			'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'
		);
		expect( within( card ).queryByRole( 'img', { name: 'Featured image' } ) ).toBeNull();
		expect(
			within( getCard( URL_SAVE.title ) ).getByRole( 'img', { name: 'Featured image' } )
		).toBeVisible();
	} );

	it( 'shows a YouTube link without a well-formed video ID as a page', async () => {
		const badId = { ...YOUTUBE_SAVE, URL: 'https://www.youtube.com/watch?v=x%22%3E%3Cb%3E' };
		await renderSnapshots( [ badId ] );
		const card = getCard( badId.title );

		expect( card.querySelector( 'iframe' ) ).toBeNull();
		expect( within( card ).queryByRole( 'img', { name: 'Featured image' } ) ).toBeVisible();
	} );

	it( 'opens a selected snapshot once when Enter is pressed', async () => {
		const title = await renderSnapshots( [ URL_SAVE ] );
		const user = userEvent.setup();
		await selectFirstCard( user, title );
		const titleClick = vi.fn();
		title.addEventListener( 'click', titleClick );

		await user.keyboard( '{Enter}' );

		expect( windowOpen ).toHaveBeenCalledTimes( 1 );
		expect( windowOpen ).toHaveBeenCalledWith( URL_SAVE.URL, '_blank', 'noopener,noreferrer' );
		expect( titleClick ).not.toHaveBeenCalled();
	} );

	it( 'leaves Enter to a focused Save button on a selected snapshot', async () => {
		const title = await renderSnapshots( [ URL_SAVE ] );
		const user = userEvent.setup();
		await selectFirstCard( user, title );
		const saveButton = await getEnabledSaveButton( URL_SAVE.title );
		const unsave = nock( BASE )
			.post( '/wpcom/v2/read/saved/delete', { url: URL_SAVE.URL, source: SOURCE } )
			.reply( 200, { saved: false, key: { url: URL_SAVE.URL }, total: 0 } );
		mockSavedEndpoint( [] );
		saveButton.focus();

		await user.keyboard( '{Enter}' );

		await waitFor( () => expect( unsave.isDone() ).toBe( true ) );
		expect( windowOpen ).not.toHaveBeenCalled();
	} );

	it.each( [
		{ kind: 'URL save', post: URL_SAVE, body: { url: URL_SAVE.URL } },
		{ kind: 'deleted feed item', post: PRUNED_FEED_ITEM, body: { feed_item_id: 64089 } },
	] )( 'unsaves a $kind by its saved key', async ( { post, body } ) => {
		await renderSnapshots( [ URL_SAVE, PRUNED_FEED_ITEM ] );
		const saveButton = await getEnabledSaveButton( post.title );
		const unsave = nock( BASE )
			.post( '/wpcom/v2/read/saved/delete', { ...body, source: SOURCE } )
			.reply( 200, { saved: false, key: body, total: 1 } );
		const refetch = mockSavedEndpoint(
			[ URL_SAVE, PRUNED_FEED_ITEM ].filter( ( saved ) => saved !== post )
		);

		await userEvent.setup().click( saveButton );

		await waitFor( () =>
			expect( screen.queryByRole( 'link', { name: post.title } ) ).not.toBeInTheDocument()
		);
		expect( unsave.isDone() ).toBe( true );
		expect( refetch.isDone() ).toBe( true );
		expect( windowOpen ).not.toHaveBeenCalled();
	} );
} );
