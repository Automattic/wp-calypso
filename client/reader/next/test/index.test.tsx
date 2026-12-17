/**
 * @vitest-environment jsdom
 */
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { useSyncExternalStore } from 'react';
import { vi } from 'vitest';
import preferences from 'calypso/state/preferences/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import ReaderNext from '../';
import { canLoadInFrame } from '../can-load-in-frame';

// jsdom doesn't load frames, so the real check would always time out.
vi.mock( '../can-load-in-frame', () => ( { canLoadInFrame: vi.fn() } ) );

const { recordReaderTracksEvent } = vi.hoisted( () => ( {
	recordReaderTracksEvent: vi.fn( () => ( { type: '@@TEST/NOOP' } ) ),
} ) );
vi.mock( 'calypso/state/reader/analytics/actions', () => ( { recordReaderTracksEvent } ) );

// The addresses visited, as the browser keeps them.
const browser = vi.hoisted( () => {
	let visited: string[] = [];
	let position = 0;
	const listeners = new Set< () => void >();
	const go = ( paths: string[], index: number ) => {
		visited = paths;
		position = index;
		listeners.forEach( ( listener ) => listener() );
	};
	return {
		go,
		getPath: () => visited[ position ],
		getVisited: () => visited,
		show: ( path: string ) => go( [ ...visited.slice( 0, position + 1 ), path ], position + 1 ),
		replace: ( path: string ) =>
			go( [ ...visited.slice( 0, position ), path, ...visited.slice( position + 1 ) ], position ),
		back: () => go( visited, position - 1 ),
		subscribe: ( listener: () => void ) => {
			listeners.add( listener );
			return () => listeners.delete( listener );
		},
	};
} );
vi.mock( '@automattic/calypso-router', () => ( {
	default: Object.assign( browser.show, { replace: browser.replace } ),
} ) );

const API = 'https://public-api.wordpress.com';

const makePost = ( id: number, overrides = {} ) => ( {
	ID: id,
	site_ID: 10,
	feed_ID: 20,
	feed_item_ID: 1000 + id,
	global_ID: `global-${ id }`,
	title: `Post ${ id }`,
	site_name: 'A Site',
	content: `<p>Content ${ id }</p>`,
	URL: `https://blog.example/${ id }`,
	is_external: false,
	...overrides,
} );

function TestRoute() {
	const path = useSyncExternalStore( browser.subscribe, browser.getPath );
	const match = path.match( /\/(feeds|blogs)\/(\d+)\/posts\/(\d+)$/ );
	if ( ! match ) {
		return <ReaderNext />;
	}
	const postId = Number( match[ 3 ] );
	const ownerId = Number( match[ 2 ] );
	return (
		<ReaderNext
			postKey={ match[ 1 ] === 'feeds' ? { feedId: ownerId, postId } : { blogId: ownerId, postId } }
		/>
	);
}

let isLiked = false;
let savedKeys: object[] = [];
let markedSeen: unknown[] = [];
let markedUnseen: unknown[] = [];

const mockStream = ( pages: ReturnType< typeof makePost >[][] ) => {
	pages.forEach( ( posts, index ) => {
		nock( API )
			.persist()
			.get( '/wpcom/v2/read/streams/following' )
			.query( ( { page } ) => Number( page ) === index + 1 )
			.reply( 200, {
				cards: posts.map( ( post ) => ( { type: 'post', data: post } ) ),
				total_cards: pages.flat().length,
				total_pages: pages.length,
			} );
	} );
	nock( API )
		.persist()
		.get( /\/rest\/v1\.\d\/sites\/10\/posts\/\d+\/likes/ )
		.query( true )
		.reply( 200, () => ( { found: isLiked ? 1 : 0, i_like: isLiked, likes: [] } ) );
	nock( API )
		.persist()
		.get( '/rest/v1.2/read/following/mine' )
		.query( true )
		.reply( 200, {
			subscriptions: [
				{
					ID: 1,
					blog_ID: 10,
					feed_ID: 20,
					URL: 'https://blog.example',
					feed_URL: 'https://blog.example/feed',
				},
			],
			total_subscriptions: 1,
			page: 1,
			number: 1,
		} );
	[ 'seen/new', 'seen/delete' ].forEach( ( action ) => {
		nock( API )
			.persist()
			.post( `/wpcom/v2/seen-posts/${ action }` )
			.reply( 200, async ( request: Request ) => {
				const marked = action === 'seen/new' ? markedSeen : markedUnseen;
				marked.push( ...( await request.json() ).feed_item_ids );
				return { status: true };
			} );
	} );
	nock( API )
		.persist()
		.get( /\/rest\/v1\.1\/read\/sites\/\d+$/ )
		.query( true )
		.reply( 200, { ID: 10, name: 'A Site', URL: 'https://blog.example' } );
	nock( API )
		.persist()
		.get( '/wpcom/v2/read/saved/keys' )
		.query( true )
		.reply( 200, () => ( { keys: savedKeys, total: savedKeys.length } ) );
};

// Reader view is part of the page, not a frame. The preloaded post is hidden.
const getReaderView = ( title: string ) =>
	screen.getByRole( 'heading', { name: title, hidden: true } ).closest( '[aria-hidden]' );

const renderPage = ( path = '/reader/next' ) => {
	browser.go( [ '/reader', path ], 1 );
	return renderWithProvider( <TestRoute />, {
		reducers: { preferences },
		initialState: {
			currentUser: { id: 1, user: { ID: 1 } },
			preferences: {
				localValues: {},
				remoteValues: {},
				fetching: false,
				lastFetchedTimestamp: 0,
			},
		},
	} );
};

describe( 'ReaderNext', () => {
	beforeEach( () => {
		vi.mocked( canLoadInFrame ).mockResolvedValue( true );
	} );

	afterEach( () => {
		nock.cleanAll();
		recordReaderTracksEvent.mockClear();
		isLiked = false;
		savedKeys = [];
		markedSeen = [];
		markedUnseen = [];
	} );

	test( 'shows the first post, with the second preloaded but hidden', async () => {
		mockStream( [ [ makePost( 1 ), makePost( 2 ), makePost( 3 ) ] ] );
		renderPage();

		const current = await screen.findByTitle( 'Post 1' );
		expect( current ).toHaveAttribute(
			'src',
			'https://blog.example/1?iframe=true&theme_preview=true'
		);
		await vi.waitFor( () => expect( current ).toHaveAttribute( 'aria-hidden', 'false' ) );
		expect( screen.getByTitle( 'Post 2' ) ).toHaveAttribute(
			'src',
			'https://blog.example/2?iframe=true&theme_preview=true'
		);
		expect( screen.getByTitle( 'Post 2' ) ).toHaveAttribute( 'aria-hidden', 'true' );
		expect( screen.queryByTitle( 'Post 3' ) ).not.toBeInTheDocument();
	} );

	test( 'Next reveals the same preloaded frame and preloads another', async () => {
		const user = userEvent.setup();
		mockStream( [ [ makePost( 1 ), makePost( 2 ), makePost( 3 ) ] ] );
		renderPage();

		const preloaded = await screen.findByTitle( 'Post 2' );
		await user.click( screen.getByRole( 'button', { name: 'Next' } ) );

		expect( screen.getByTitle( 'Post 2' ) ).toBe( preloaded );
		await vi.waitFor( () => expect( preloaded ).toHaveAttribute( 'aria-hidden', 'false' ) );
		expect( screen.queryByTitle( 'Post 1' ) ).not.toBeInTheDocument();
		expect( screen.getByTitle( 'Post 3' ) ).toHaveAttribute( 'aria-hidden', 'true' );
	} );

	test( 'loads the next page of posts and disables Next on the last post', async () => {
		const user = userEvent.setup();
		mockStream( [ [ makePost( 1 ) ], [ makePost( 2 ) ] ] );
		renderPage();

		expect( await screen.findByTitle( 'Post 2' ) ).toBeInTheDocument();
		await user.click( screen.getByRole( 'button', { name: 'Next' } ) );
		expect( screen.getByRole( 'button', { name: 'Next' } ) ).toHaveAttribute(
			'aria-disabled',
			'true'
		);
	} );

	test( 'puts each post in the address, so that Back opens the one before', async () => {
		const user = userEvent.setup();
		mockStream( [ [ makePost( 1 ), makePost( 2 ), makePost( 3 ) ] ] );
		renderPage();

		await screen.findByTitle( 'Post 1' );
		await user.click( screen.getByRole( 'button', { name: 'Next' } ) );
		expect( browser.getVisited() ).toEqual( [
			'/reader',
			'/reader/next/feeds/20/posts/1001',
			'/reader/next/feeds/20/posts/1002',
		] );

		act( () => browser.back() );
		await vi.waitFor( () =>
			expect( screen.getByTitle( 'Post 1' ) ).toHaveAttribute( 'aria-hidden', 'false' )
		);
	} );

	test( 'opens a linked post that is not in the feed, then goes on to the feed', async () => {
		const user = userEvent.setup();
		mockStream( [ [ makePost( 1 ), makePost( 2 ) ] ] );
		nock( API )
			.get( /\/read\/feed\/99\/posts\/7$/ )
			.query( true )
			.reply( 200, makePost( 7, { feed_ID: 99, feed_item_ID: 7, site_ID: 98 } ) );
		renderPage( '/reader/next/feeds/99/posts/7' );

		expect( await screen.findByTitle( 'Post 7' ) ).toBeInTheDocument();
		await screen.findByTitle( 'Post 1' );
		await user.click( screen.getByRole( 'button', { name: 'Next' } ) );
		expect( browser.getPath() ).toBe( '/reader/next/feeds/20/posts/1001' );
		// Only posts from followed sites can be marked.
		await vi.waitFor( () => expect( markedSeen ).toEqual( [ 1001 ] ) );
	} );

	test( 'marks only the posts viewed as seen', async () => {
		const user = userEvent.setup();
		mockStream( [ [ makePost( 1 ), makePost( 2 ), makePost( 3 ) ] ] );
		renderPage();

		await screen.findByTitle( 'Post 2' );
		await vi.waitFor( () => expect( markedSeen ).toEqual( [ 1001 ] ) );
		await user.click( screen.getByRole( 'button', { name: 'Next' } ) );
		await vi.waitFor( () => expect( markedSeen ).toEqual( [ 1001, 1002 ] ) );
	} );

	test( 'skips seen posts, looking further down the feed for unread ones', async () => {
		const seen = { is_seen: true };
		mockStream( [
			[ makePost( 1, seen ), makePost( 2, seen ) ],
			[ makePost( 3 ), makePost( 4, seen ), makePost( 5 ) ],
		] );
		renderPage();

		expect( await screen.findByTitle( 'Post 3' ) ).toBeInTheDocument();
		expect( screen.getByTitle( 'Post 5' ) ).toHaveAttribute( 'aria-hidden', 'true' );
		expect( browser.getPath() ).toBe( '/reader/next/feeds/20/posts/1003' );
	} );

	test( 'says so when every post is seen', async () => {
		mockStream( [ [ makePost( 1, { is_seen: true } ) ] ] );
		renderPage();

		expect( await screen.findByText( 'You’re all caught up.' ) ).toBeVisible();
	} );

	test( 'likes the current post', async () => {
		const user = userEvent.setup();
		mockStream( [ [ makePost( 1 ), makePost( 2 ) ] ] );
		const likeRequest = nock( API )
			.post( /\/rest\/v1\.\d\/sites\/10\/posts\/1\/likes\/new/ )
			.query( true )
			.reply( 200, () => {
				isLiked = true;
				return { success: true, i_like: true, like_count: 1 };
			} );
		renderPage();

		await user.click( await screen.findByRole( 'button', { name: 'Like' } ) );

		expect( await screen.findByRole( 'button', { name: 'Liked' } ) ).toBeVisible();
		await vi.waitFor( () => expect( likeRequest.isDone() ).toBe( true ) );
	} );

	test( 'records an event for each action', async () => {
		const user = userEvent.setup();
		mockStream( [ [ makePost( 1 ), makePost( 2 ) ] ] );
		[ 'new', 'mine/delete' ].forEach( ( action ) => {
			nock( API )
				.post( new RegExp( `/rest/v1\\.\\d/sites/10/posts/1/likes/${ action }` ) )
				.query( true )
				.reply( 200, () => {
					isLiked = action === 'new';
					return { success: true, i_like: isLiked, like_count: isLiked ? 1 : 0 };
				} );
		} );
		renderPage();
		const clickAndExpect = async ( name: string, event: string, props: object, postId = 1 ) => {
			const role = name === 'Open post' ? 'link' : 'button';
			await user.click( await screen.findByRole( role, { name } ) );
			expect( recordReaderTracksEvent ).toHaveBeenLastCalledWith( event, props, {
				post: expect.objectContaining( { ID: postId } ),
			} );
		};

		const openEvent = 'calypso_reader_next_open_post_clicked';
		const viewEvent = 'calypso_reader_next_view_switched';
		await clickAndExpect( 'Open post', openEvent, { view: 'original' } );
		await clickAndExpect( 'Reader view', viewEvent, { view: 'reader' } );
		await clickAndExpect( 'Open post', openEvent, { view: 'reader' } );
		await clickAndExpect( 'Original', viewEvent, { view: 'original' } );
		await clickAndExpect( 'Like', 'calypso_reader_article_liked', { context: 'next' } );
		await clickAndExpect( 'Liked', 'calypso_reader_article_unliked', { context: 'next' } );
		const context = { context: 'next' };
		await clickAndExpect( 'Mark as unread', 'calypso_reader_mark_as_unseen_clicked', context );
		await clickAndExpect( 'Mark as read', 'calypso_reader_mark_as_seen_clicked', context );
		await clickAndExpect( 'Next', 'calypso_reader_next_clicked', { position: 1 }, 2 );
		expect( recordReaderTracksEvent ).toHaveBeenCalledTimes( 9 );
	} );

	test( 'offers no Like for a post from an external feed', async () => {
		mockStream( [ [ makePost( 1, { is_external: true } ) ] ] );
		renderPage();

		expect( await screen.findByTitle( 'Post 1' ) ).toBeInTheDocument();
		expect( screen.queryByRole( 'button', { name: 'Like' } ) ).not.toBeInTheDocument();
	} );

	test( 'switches to the post as the full post shows it, without its action bar', async () => {
		const user = userEvent.setup();
		mockStream( [ [ makePost( 1 ), makePost( 2 ) ] ] );
		renderPage();

		await user.click( await screen.findByRole( 'button', { name: 'Reader view' } ) );

		expect( screen.queryByTitle( 'Post 1' ) ).not.toBeInTheDocument();
		expect( getReaderView( 'Post 1' ) ).toHaveAttribute( 'aria-hidden', 'false' );
		expect( screen.getByText( 'Content 1' ) ).toBeVisible();
		expect( document.querySelector( '.reader-full-post__action-bar' ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'button', { name: 'Original' } ) ).toBeVisible();
		// The site's next post follows the choice.
		expect( getReaderView( 'Post 2' ) ).toHaveAttribute( 'aria-hidden', 'true' );
	} );

	test( 'shows the excerpt of a post without content', async () => {
		mockStream( [
			[
				makePost( 1, {
					site_is_private: true,
					content: '',
					excerpt: '<p>Only a summary</p>',
					better_excerpt: '<p>Only a summary</p>',
					use_excerpt: true,
				} ),
			],
		] );
		renderPage();

		expect( await screen.findByText( 'Only a summary' ) ).toBeVisible();
	} );

	test( 'never frames a page on the domain this page is on', async () => {
		mockStream( [ [ makePost( 1, { URL: `${ window.location.origin }/me` } ) ] ] );
		renderPage();

		expect( await screen.findByText( 'Content 1' ) ).toBeVisible();
		expect( screen.queryByTitle( 'Post 1' ) ).not.toBeInTheDocument();
	} );

	test.each( [
		[ 'on another domain', true, true ],
		[ 'that may redirect to our domain', 'unknown' as const, false ],
	] )( 'a page %s gets its own cookies: %s', async ( _type, canLoad, hasOrigin ) => {
		vi.mocked( canLoadInFrame ).mockResolvedValue( canLoad );
		mockStream( [ [ makePost( 1, { URL: 'https://blog.test/1' } ) ] ] );
		renderPage();

		const sandbox = ( await screen.findByTitle( 'Post 1' ) ).getAttribute( 'sandbox' );
		expect( sandbox?.includes( 'allow-same-origin' ) ).toBe( hasOrigin );
		expect( sandbox ).not.toContain( 'allow-top-navigation' );
	} );

	test( 'shows a cross-post’s original, and marks the cross-post as seen', async () => {
		mockStream( [
			[
				makePost( 1, {
					tags: { 'p2-xpost': {} },
					metadata: [
						{ key: 'xpost_origin', value: '55:66' },
						{ key: '_xpost_original_permalink', value: 'https://origin.example/66' },
					],
				} ),
			],
		] );
		nock( API )
			.get( /\/read\/sites\/55\/posts\/66$/ )
			.query( true )
			.reply( 200, makePost( 66, { site_ID: 55, feed_ID: 56, URL: 'https://origin.example/66' } ) );
		renderPage();

		expect( await screen.findByTitle( 'Post 66' ) ).toBeInTheDocument();
		expect( browser.getPath() ).toBe( '/reader/next/blogs/55/posts/66' );
		await vi.waitFor( () => expect( markedSeen ).toEqual( [ 1001 ] ) );
	} );

	test( 'shows a post that is on two pages once', async () => {
		const user = userEvent.setup();
		mockStream( [
			[ makePost( 1 ), makePost( 2 ) ],
			[ makePost( 2 ), makePost( 3 ) ],
		] );
		renderPage();

		await screen.findByTitle( 'Post 2' );
		await user.click( screen.getByRole( 'button', { name: 'Next' } ) );
		await screen.findByTitle( 'Post 3' );
		await user.click( screen.getByRole( 'button', { name: 'Next' } ) );
		expect( browser.getPath() ).toBe( '/reader/next/feeds/20/posts/1003' );
	} );

	test( 'marks the current post as unread, and leaves it so', async () => {
		const user = userEvent.setup();
		mockStream( [ [ makePost( 1 ), makePost( 2 ) ] ] );
		renderPage();

		await user.click( await screen.findByRole( 'button', { name: 'Mark as unread' } ) );

		expect( await screen.findByRole( 'button', { name: 'Mark as read' } ) ).toBeVisible();
		expect( markedUnseen ).toEqual( [ 1001 ] );
		expect( markedSeen ).toEqual( [ 1001 ] );
	} );

	test( 'leaves a post opened as read unread after marking it so', async () => {
		const user = userEvent.setup();
		mockStream( [ [ makePost( 1, { is_seen: true } ), makePost( 2 ) ] ] );
		renderPage( '/reader/next/feeds/20/posts/1001' );

		await user.click( await screen.findByRole( 'button', { name: 'Mark as unread' } ) );

		expect( await screen.findByRole( 'button', { name: 'Mark as read' } ) ).toBeVisible();
		expect( markedSeen ).toEqual( [] );
	} );

	test( 'saves the current post to read later', async () => {
		const user = userEvent.setup();
		mockStream( [ [ makePost( 1 ), makePost( 2 ) ] ] );
		nock( API )
			.post( '/wpcom/v2/read/saved/new' )
			.reply( 200, async ( request: Request ) => {
				const { blog_id, post_id } = await request.json();
				savedKeys = [ { blog_id, post_id, date_saved: '2026-10-01T00:00:00+00:00' } ];
				return { saved: true, key: { blog_id, post_id }, total: 1 };
			} );
		renderPage();

		const button = await screen.findByRole( 'button', { name: 'Save to read later' } );
		await vi.waitFor( () => expect( button ).not.toHaveAttribute( 'aria-disabled', 'true' ) );
		await user.click( button );

		expect( await screen.findByRole( 'button', { name: 'Saved' } ) ).toBeVisible();
		expect( savedKeys ).toEqual( [ expect.objectContaining( { blog_id: 10, post_id: 1 } ) ] );
	} );

	test( 'opens only the posts whose site refuses frames in Reader view', async () => {
		const user = userEvent.setup();
		vi.mocked( canLoadInFrame ).mockImplementation( async ( url ) => ! url.includes( '/2?' ) );
		mockStream( [ [ makePost( 1 ), makePost( 2 ) ] ] );
		renderPage();

		await vi.waitFor( () => expect( getReaderView( 'Post 2' ) ).toBeInTheDocument() );
		expect( screen.getByTitle( 'Post 1' ) ).toHaveAttribute(
			'src',
			'https://blog.example/1?iframe=true&theme_preview=true'
		);

		// The bar can still force the original page.
		await user.click( screen.getByRole( 'button', { name: 'Next' } ) );
		await user.click( screen.getByRole( 'button', { name: 'Original' } ) );
		expect( screen.getByTitle( 'Post 2' ) ).toHaveAttribute(
			'src',
			'https://blog.example/2?iframe=true&theme_preview=true'
		);
	} );

	test( 'keeps the query and hash of the post when hiding its admin bar', async () => {
		mockStream( [ [ makePost( 1, { URL: 'https://blog.example/?p=1#more' } ) ] ] );
		renderPage();

		expect( await screen.findByTitle( 'Post 1' ) ).toHaveAttribute(
			'src',
			'https://blog.example/?p=1&iframe=true&theme_preview=true#more'
		);
		expect( screen.getByRole( 'link', { name: 'Open post' } ) ).toHaveAttribute(
			'href',
			'https://blog.example/?p=1#more'
		);
	} );

	test( 'remembers Reader view for the site a post is on, not for its whole feed', async () => {
		const user = userEvent.setup();
		mockStream( [
			[ makePost( 1 ), makePost( 2, { URL: 'https://other.example/2' } ), makePost( 3 ) ],
		] );
		renderPage();

		await user.click( await screen.findByRole( 'button', { name: 'Reader view' } ) );
		expect( getReaderView( 'Post 1' ) ).toBeInTheDocument();
		expect( screen.getByTitle( 'Post 2' ) ).toHaveAttribute(
			'src',
			'https://other.example/2?iframe=true&theme_preview=true'
		);

		await user.click( screen.getByRole( 'button', { name: 'Next' } ) );
		expect( getReaderView( 'Post 3' ) ).toBeInTheDocument();
	} );

	test( 'shows the linked page for link feeds, or a link to it when refused', async () => {
		const user = userEvent.setup();
		vi.mocked( canLoadInFrame ).mockImplementation( async ( url ) => ! url.includes( '/2?' ) );
		const hackerNews = { feed_URL: 'http://news.ycombinator.com/rss', is_external: true };
		mockStream( [ [ makePost( 1, hackerNews ), makePost( 2, hackerNews ) ] ] );
		renderPage();

		expect( await screen.findByTitle( 'Post 1' ) ).toHaveAttribute(
			'src',
			'https://blog.example/1?iframe=true&theme_preview=true'
		);
		expect( screen.queryByRole( 'button', { name: 'Reader view' } ) ).not.toBeInTheDocument();

		await user.click( screen.getByRole( 'button', { name: 'Next' } ) );
		expect( await screen.findByText( 'blog.example can’t be shown here.' ) ).toBeVisible();
		const notice = within( getReaderView( 'Post 2' ) as HTMLElement );
		expect( notice.getByRole( 'link', { name: 'Open post' } ) ).toHaveAttribute(
			'href',
			'https://blog.example/2'
		);
	} );

	test.each( [
		[ 'public', {} ],
		[ 'private', { site_is_private: true } ],
	] )( 'links to the page of a %s post, in a new tab', async ( _type, overrides ) => {
		mockStream( [ [ makePost( 1, overrides ), makePost( 2 ) ] ] );
		renderPage();

		const link = await screen.findByRole( 'link', { name: 'Open post' } );
		expect( link ).toHaveAttribute( 'href', 'https://blog.example/1' );
		expect( link ).toHaveAttribute( 'target', '_blank' );
	} );

	test( 'loads http links over https, but opens them as they are', async () => {
		mockStream( [ [ makePost( 1, { URL: 'http://blog.example/1' } ) ] ] );
		renderPage();

		expect( await screen.findByTitle( 'Post 1' ) ).toHaveAttribute(
			'src',
			'https://blog.example/1?iframe=true&theme_preview=true'
		);
		expect( screen.getByRole( 'link', { name: 'Open post' } ) ).toHaveAttribute(
			'href',
			'http://blog.example/1'
		);
	} );

	test.each( [
		[ 'private', { site_is_private: true } ],
		[ 'unsafe-link', { URL: 'javascript:alert(1)' } ],
	] )( 'opens %s posts in Reader view', async ( _type, overrides ) => {
		mockStream( [ [ makePost( 1, overrides ) ] ] );
		renderPage();

		expect( await screen.findByText( 'Content 1' ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'Original' } ) ).not.toBeInTheDocument();
	} );
} );
