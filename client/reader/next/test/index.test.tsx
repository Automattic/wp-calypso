/**
 * @vitest-environment jsdom
 */
import { Omnibar } from '@automattic/omnibar';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import { useOmnibarExtraNodes } from 'calypso/layout/masterbar/omnibar-extra-nodes';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import ReaderNext from '../';
import { canLoadInFrame } from '../can-load-in-frame';

// jsdom doesn't load frames, so the real check would always time out.
vi.mock( '../can-load-in-frame', () => ( { canLoadInFrame: vi.fn() } ) );

const { recordReaderTracksEvent } = vi.hoisted( () => ( {
	recordReaderTracksEvent: vi.fn( () => ( { type: '@@TEST/NOOP' } ) ),
} ) );
vi.mock( 'calypso/state/reader/analytics/actions', () => ( { recordReaderTracksEvent } ) );

const API = 'https://public-api.wordpress.com';

const makePost = ( id: number, overrides = {} ) => ( {
	ID: id,
	site_ID: 10,
	feed_ID: 20,
	feed_item_ID: 1000 + id,
	global_ID: id,
	title: `Post ${ id }`,
	site_name: 'A Site',
	content: `<p>Content ${ id }</p>`,
	URL: `https://example.com/${ id }`,
	is_external: false,
	...overrides,
} );

function TestOmnibar() {
	return <Omnibar nodes={ { userNodes: useOmnibarExtraNodes() } } />;
}

let isLiked = false;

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
};

const renderPage = () =>
	renderWithProvider(
		<>
			<TestOmnibar />
			<ReaderNext />
		</>,
		{ initialState: { currentUser: { id: 1, user: { ID: 1 } } } }
	);

describe( 'ReaderNext', () => {
	beforeEach( () => {
		vi.mocked( canLoadInFrame ).mockResolvedValue( true );
	} );

	afterEach( () => {
		nock.cleanAll();
		recordReaderTracksEvent.mockClear();
		isLiked = false;
	} );

	test( 'shows the first post, with the second preloaded but hidden', async () => {
		mockStream( [ [ makePost( 1 ), makePost( 2 ), makePost( 3 ) ] ] );
		renderPage();

		const current = await screen.findByTitle( 'Post 1' );
		expect( current ).toHaveAttribute(
			'src',
			'https://example.com/1?iframe=true&theme_preview=true'
		);
		await vi.waitFor( () => expect( current ).toHaveAttribute( 'aria-hidden', 'false' ) );
		expect( screen.getByTitle( 'Post 2' ) ).toHaveAttribute(
			'src',
			'https://example.com/2?iframe=true&theme_preview=true'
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
			await user.click( await screen.findByRole( 'button', { name } ) );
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
		await clickAndExpect( 'Next', 'calypso_reader_next_clicked', { position: 1 }, 2 );
		expect( recordReaderTracksEvent ).toHaveBeenCalledTimes( 7 );
	} );

	test( 'offers no Like for a post from an external feed', async () => {
		mockStream( [ [ makePost( 1, { is_external: true } ) ] ] );
		renderPage();

		expect( await screen.findByTitle( 'Post 1' ) ).toBeInTheDocument();
		expect( screen.queryByRole( 'button', { name: 'Like' } ) ).not.toBeInTheDocument();
	} );

	test( 'switches to the post content in a frame that cannot run scripts', async () => {
		const user = userEvent.setup();
		mockStream( [ [ makePost( 1 ), makePost( 2 ) ] ] );
		renderPage();

		await user.click( await screen.findByRole( 'button', { name: 'Reader view' } ) );

		const frame = screen.getByTitle( 'Post 1' );
		expect( frame ).not.toHaveAttribute( 'src' );
		expect( frame.getAttribute( 'srcdoc' ) ).toContain( 'Content 1' );
		expect( frame.getAttribute( 'sandbox' ) ).not.toContain( 'allow-scripts' );
		expect( screen.getByRole( 'button', { name: 'Original' } ) ).toBeVisible();
		// The site's next post follows the choice.
		expect( screen.getByTitle( 'Post 2' ) ).toHaveAttribute( 'srcdoc' );
	} );

	test( 'opens only the posts whose site refuses frames in Reader view', async () => {
		const user = userEvent.setup();
		vi.mocked( canLoadInFrame ).mockImplementation( async ( url ) => ! url.includes( '/2?' ) );
		mockStream( [ [ makePost( 1 ), makePost( 2 ) ] ] );
		renderPage();

		await vi.waitFor( () => expect( screen.getByTitle( 'Post 2' ) ).toHaveAttribute( 'srcdoc' ) );
		expect( screen.getByTitle( 'Post 1' ) ).toHaveAttribute(
			'src',
			'https://example.com/1?iframe=true&theme_preview=true'
		);

		// The bar can still force the original page.
		await user.click( screen.getByRole( 'button', { name: 'Next' } ) );
		await user.click( screen.getByRole( 'button', { name: 'Original' } ) );
		expect( screen.getByTitle( 'Post 2' ) ).toHaveAttribute(
			'src',
			'https://example.com/2?iframe=true&theme_preview=true'
		);
	} );

	test( 'keeps the query and hash of the post when hiding its admin bar', async () => {
		mockStream( [ [ makePost( 1, { URL: 'https://example.com/?p=1#more' } ) ] ] );
		renderPage();

		expect( await screen.findByTitle( 'Post 1' ) ).toHaveAttribute(
			'src',
			'https://example.com/?p=1&iframe=true&theme_preview=true#more'
		);
		expect( screen.getByRole( 'button', { name: 'Open post' } ) ).toHaveAttribute(
			'href',
			'https://example.com/?p=1#more'
		);
	} );

	test( 'remembers Reader view for the site a post is on, not for its whole feed', async () => {
		const user = userEvent.setup();
		mockStream( [
			[ makePost( 1 ), makePost( 2, { URL: 'https://other.example/2' } ), makePost( 3 ) ],
		] );
		renderPage();

		await user.click( await screen.findByRole( 'button', { name: 'Reader view' } ) );
		expect( screen.getByTitle( 'Post 1' ) ).toHaveAttribute( 'srcdoc' );
		expect( screen.getByTitle( 'Post 2' ) ).toHaveAttribute(
			'src',
			'https://other.example/2?iframe=true&theme_preview=true'
		);

		await user.click( screen.getByRole( 'button', { name: 'Next' } ) );
		expect( screen.getByTitle( 'Post 3' ) ).toHaveAttribute( 'srcdoc' );
	} );

	test( 'shows the linked page for link feeds, or a link to it when refused', async () => {
		const user = userEvent.setup();
		vi.mocked( canLoadInFrame ).mockImplementation( async ( url ) => ! url.includes( '/2?' ) );
		const hackerNews = { feed_URL: 'http://news.ycombinator.com/rss', is_external: true };
		mockStream( [ [ makePost( 1, hackerNews ), makePost( 2, hackerNews ) ] ] );
		renderPage();

		expect( await screen.findByTitle( 'Post 1' ) ).toHaveAttribute(
			'src',
			'https://example.com/1?iframe=true&theme_preview=true'
		);
		expect( screen.queryByRole( 'button', { name: 'Reader view' } ) ).not.toBeInTheDocument();

		await user.click( screen.getByRole( 'button', { name: 'Next' } ) );
		await vi.waitFor( () => expect( screen.getByTitle( 'Post 2' ) ).toHaveAttribute( 'srcdoc' ) );
		const html = screen.getByTitle( 'Post 2' ).getAttribute( 'srcdoc' );
		expect( html ).toContain( 'example.com doesn’t allow its pages to be shown here.' );
		expect( html ).toContain( 'href="https://example.com/2"' );
	} );

	test.each( [
		[ 'public', {} ],
		[ 'private', { site_is_private: true } ],
	] )( 'links to the page of a %s post, in a new tab', async ( _type, overrides ) => {
		mockStream( [ [ makePost( 1, overrides ), makePost( 2 ) ] ] );
		renderPage();

		// Omnibar links have a button role.
		const link = await screen.findByRole( 'button', { name: 'Open post' } );
		expect( link ).toHaveAttribute( 'href', 'https://example.com/1' );
		expect( link ).toHaveAttribute( 'target', '_blank' );
	} );

	test( 'loads http links over https', async () => {
		mockStream( [ [ makePost( 1, { URL: 'http://example.com/1' } ) ] ] );
		renderPage();

		expect( await screen.findByTitle( 'Post 1' ) ).toHaveAttribute(
			'src',
			'https://example.com/1?iframe=true&theme_preview=true'
		);
	} );

	test.each( [
		[ 'private', { site_is_private: true } ],
		[ 'unsafe-link', { URL: 'javascript:alert(1)' } ],
	] )( 'opens %s posts in Reader view', async ( _type, overrides ) => {
		mockStream( [ [ makePost( 1, overrides ) ] ] );
		renderPage();

		expect( ( await screen.findByTitle( 'Post 1' ) ).getAttribute( 'srcdoc' ) ).toContain(
			'Content 1'
		);
		expect( screen.queryByRole( 'button', { name: 'Original' } ) ).not.toBeInTheDocument();
	} );
} );
