/**
 * @vitest-environment jsdom
 */
import { markReaderPostsAsSeen, markReaderWpcomPostsAsSeen } from '@automattic/api-core';
import {
	getSiteSubscriptionsQueryKey,
	isAutomatticianQuery,
	readSubscribedListsQuery,
} from '@automattic/api-queries';
import { analyticsEvents } from '@automattic/calypso-analytics';
import { QueryClient } from '@tanstack/react-query';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import { bumpStatWithPageView } from 'calypso/lib/analytics/mc';
import { runFastRules } from 'calypso/reader/data/post/normalization';
import { resetSeenPostGlobalIdsForTests } from 'calypso/reader/mark-post-seen';
import preferences from 'calypso/state/preferences/reducer';
import { getCalypsoQueryClient } from 'calypso/state/query-client';
import route from 'calypso/state/route/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import ReaderPostCard from '../index';

vi.mock( '@automattic/api-core', async () => ( {
	...( await vi.importActual( '@automattic/api-core' ) ),
	markReaderPostsAsSeen: vi.fn().mockResolvedValue( { status: true } ),
	markReaderWpcomPostsAsSeen: vi.fn().mockResolvedValue( { status: true } ),
} ) );
vi.mock( 'calypso/lib/analytics/mc', () => ( {
	bumpStat: vi.fn(),
	bumpStatWithPageView: vi.fn(),
} ) );

vi.mock( 'calypso/state/query-client', async () => ( {
	...( await vi.importActual( 'calypso/state/query-client' ) ),
	getCalypsoQueryClient: vi.fn(),
} ) );

const post = {
	ID: 1,
	site_ID: 2,
	feed_ID: 3,
	feed_item_ID: 4,
	global_ID: 5,
	is_seen: false,
	URL: 'https://example.com/post',
	title: 'A day in the mountains',
	excerpt: 'We headed north…',
	content: '<p>We headed north.</p><p>We made it to the lake.</p>',
	content_no_html: 'We headed north. We made it to the lake.',
	date: '2026-12-01T00:00:00Z',
	discussion: { comments_open: true, comment_count: 0 },
};
const site = { ID: 2, URL: 'https://example.com', is_private: false };

const isRead = { feedId: 3, feedItemIds: [ 4 ], source: 'reader-web' };

function renderCard( overrides = {}, { showReadStatus = true, currentUser, ...props } = {} ) {
	const queryClient = new QueryClient( { defaultOptions: { queries: { retry: false } } } );
	const subscriptions = [ { feed_ID: 3, blog_ID: 2, is_following: true } ];
	queryClient.setQueryData( getSiteSubscriptionsQueryKey(), {
		pages: [ { subscriptions, totalCount: 1 } ],
		pageParams: [ 1 ],
	} );
	queryClient.setQueryData( isAutomatticianQuery().queryKey, { number: 0, teams: [] } );
	queryClient.setQueryData( readSubscribedListsQuery().queryKey, { lists: [] } );

	getCalypsoQueryClient.mockReturnValue( queryClient );

	const onClick = vi.fn();
	const card = ( extra ) => (
		<ReaderPostCard
			post={ { ...post, ...overrides } }
			site={ site }
			streamKey="following"
			onClick={ onClick }
			{ ...props }
			{ ...extra }
		/>
	);
	const { rerender, container } = renderWithProvider( card(), {
		queryClient,
		reducers: { preferences, route },
		initialState: {
			preferences: { remoteValues: { 'reader-seen-posts': showReadStatus } },
			route: { path: { current: '/reader' } },
			...( currentUser && { currentUser } ),
		},
	} );
	return {
		user: userEvent.setup(),
		onClick,
		container,
		update: ( extra ) => rerender( card( extra ) ),
	};
}

const readMore = () => screen.getByRole( 'button', { name: 'Read more' } );
const showLess = () => screen.getByRole( 'button', { name: 'Show less' } );
const middleClick = ( user, target ) => user.pointer( { keys: '[MouseMiddle]', target } );

describe( 'Reading a post from a stream card', () => {
	let events;
	const recordEvent = ( name, properties ) => events.push( { name, properties } );
	const eventsNamed = ( name ) => events.filter( ( event ) => event.name === name );
	const opens = () => eventsNamed( 'calypso_reader_article_opened' );
	const clickouts = () =>
		eventsNamed( 'calypso_reader_permalink_click' ).map( ( { properties } ) => [
			properties.source,
			properties.click_type,
		] );
	// jsdom cannot navigate, so keep link clicks from logging "Not implemented" errors.
	const preventNavigation = ( event ) => event.preventDefault();

	beforeAll( () => document.addEventListener( 'click', preventNavigation ) );
	afterAll( () => document.removeEventListener( 'click', preventNavigation ) );

	beforeEach( () => {
		events = [];
		vi.clearAllMocks();
		resetSeenPostGlobalIdsForTests();
		analyticsEvents.on( 'record-event', recordEvent );
	} );
	afterEach( () => analyticsEvents.off( 'record-event', recordEvent ) );

	describe( 'as a read', () => {
		it( 'counts one read, view and open however often the post is expanded', async () => {
			const railcar = { railcar: 'abc', fetch_algo: 'algo' };
			const { user } = renderCard( { railcar } );
			await user.click( readMore() );
			await user.click( showLess() );
			await user.click( readMore() );

			expect( markReaderPostsAsSeen ).toHaveBeenCalledExactlyOnceWith( isRead );
			expect( bumpStatWithPageView ).toHaveBeenCalledExactlyOnceWith(
				expect.objectContaining( { blog: 2, post: 1, reader: 1 } )
			);
			expect( opens() ).toHaveLength( 1 );
			expect( opens()[ 0 ].properties ).toMatchObject( {
				blog_id: 2,
				post_id: 1,
				feed_id: 3,
				feed_item_id: 4,
				is_following: true,
			} );
			expect( eventsNamed( 'calypso_traintracks_interact' ) ).toHaveLength( 1 );
		} );

		it( 'marks the post as read again after it was marked as unread', async () => {
			const { user, update } = renderCard();
			await user.click( readMore() );
			update( { post: { ...post, is_seen: true } } );
			update( { post: { ...post, is_seen: false } } );
			await user.click( showLess() );
			await user.click( readMore() );
			expect( markReaderPostsAsSeen ).toHaveBeenCalledTimes( 2 );
			expect( opens() ).toHaveLength( 1 );
		} );

		it( 'counts the view once the site has loaded', async () => {
			const { user, update } = renderCard( {}, { site: undefined } );
			await user.click( readMore() );
			expect( bumpStatWithPageView ).not.toHaveBeenCalled();
			update( { site } );
			expect( bumpStatWithPageView ).toHaveBeenCalledOnce();
			update( { site: { ...site } } );
			expect( bumpStatWithPageView ).toHaveBeenCalledOnce();
		} );

		it.each( [
			[ 'click', ( user, link ) => user.click( link ), 'card_title' ],
			[ 'middle_click', middleClick, 'card_title_with_modifier' ],
		] )(
			'marks the post as read on a title %s, without a Reader view',
			async ( type, press, source ) => {
				const { user } = renderCard();
				await press( user, screen.getByRole( 'link', { name: post.title } ) );

				await waitFor( () =>
					expect( markReaderPostsAsSeen ).toHaveBeenCalledExactlyOnceWith( isRead )
				);
				expect( opens() ).toHaveLength( 1 );
				expect( opens()[ 0 ].properties ).toHaveProperty( 'is_following', true );
				expect( clickouts() ).toStrictEqual( [ [ source, type ] ] );
				expect( bumpStatWithPageView ).not.toHaveBeenCalled();
			}
		);

		it( 'ignores a right-click on the title', async () => {
			const { user } = renderCard();
			await user.pointer( {
				keys: '[MouseRight]',
				target: screen.getByRole( 'link', { name: post.title } ),
			} );
			expect( markReaderPostsAsSeen ).not.toHaveBeenCalled();
			expect( opens() ).toHaveLength( 0 );
		} );

		it( 'marks posts without a feed item as read by blog', async () => {
			const { user } = renderCard( { feed_item_ID: undefined } );
			await user.click( readMore() );
			expect( markReaderWpcomPostsAsSeen ).toHaveBeenCalledExactlyOnceWith( {
				blogId: 2,
				postIds: [ 1 ],
				source: 'reader-web',
			} );
			expect( markReaderPostsAsSeen ).not.toHaveBeenCalled();
		} );

		it.each( [
			[ 'the post is already read', { is_seen: true }, {} ],
			[ 'read status is off', {}, { showReadStatus: false } ],
		] )(
			'does not mark it as read when %s, but still records it',
			async ( _, overrides, options ) => {
				const { user } = renderCard( overrides, options );
				await user.click( readMore() );
				expect( markReaderPostsAsSeen ).not.toHaveBeenCalled();
				expect( opens() ).toHaveLength( 1 );
				expect( bumpStatWithPageView ).toHaveBeenCalledOnce();
			}
		);
	} );

	describe( 'in the Full post view', () => {
		let showEnd;

		beforeEach( () => {
			vi.useFakeTimers();
			vi.stubGlobal(
				'IntersectionObserver',
				class {
					constructor( callback ) {
						this.callback = callback;
						this.thresholds = [ 0 ];
					}
					observe = ( target ) => {
						showEnd = ( isIntersecting ) =>
							act( () =>
								this.callback( [
									{ target, isIntersecting, intersectionRatio: isIntersecting ? 1 : 0 },
								] )
							);
					};
					unobserve = vi.fn();
					disconnect = vi.fn();
				}
			);
		} );
		afterEach( () => {
			vi.useRealTimers();
			vi.unstubAllGlobals();
		} );

		const wait = ( ms ) => act( () => vi.advanceTimersByTimeAsync( ms ) );

		it( 'shows the entire post without a toggle, and leaves it unread', async () => {
			renderCard( {}, { view: 'full-post' } );
			await wait( 5000 );
			expect( screen.getByText( 'We made it to the lake.' ) ).toBeVisible();
			expect( screen.queryByRole( 'button', { name: 'Read more' } ) ).not.toBeInTheDocument();
			expect( screen.queryByRole( 'button', { name: 'Show less' } ) ).not.toBeInTheDocument();
			expect( markReaderPostsAsSeen ).not.toHaveBeenCalled();
		} );

		it( 'marks the post as read once its end stays on screen, without counting an open', async () => {
			renderCard( {}, { view: 'full-post' } );
			showEnd( true );
			await wait( 2000 );
			expect( markReaderPostsAsSeen ).toHaveBeenCalledExactlyOnceWith( isRead );
			expect( bumpStatWithPageView ).toHaveBeenCalledOnce();
			expect( opens() ).toHaveLength( 0 );
		} );

		it( 'leaves the post unread when its end is only scrolled past', async () => {
			renderCard( {}, { view: 'full-post' } );
			showEnd( true );
			await wait( 1000 );
			showEnd( false );
			await wait( 5000 );
			expect( markReaderPostsAsSeen ).not.toHaveBeenCalled();
		} );

		it( 'leaves the post unread when the view changes before the delay is over', async () => {
			const { update } = renderCard( {}, { view: 'full-post' } );
			showEnd( true );
			await wait( 1000 );
			update( { view: 'summary' } );
			await wait( 5000 );
			expect( markReaderPostsAsSeen ).not.toHaveBeenCalled();
			expect( bumpStatWithPageView ).not.toHaveBeenCalled();
		} );

		it( 'keeps links in a short post whose excerpt has all its text', () => {
			renderCard(
				{
					excerpt: 'See the map.',
					content: '<p>See <a href="https://example.org/map">the map</a>.</p>',
					content_no_html: 'See the map.',
				},
				{ view: 'full-post' }
			);
			expect( screen.getByRole( 'link', { name: 'the map' } ) ).toBeVisible();
		} );

		it( 'keeps the link to the site on excerpt-only posts', () => {
			renderCard( { use_excerpt: true }, { view: 'full-post' } );
			expect( screen.getByRole( 'link', { name: 'Read on site' } ) ).toBeVisible();
			expect( screen.queryByText( 'We made it to the lake.' ) ).not.toBeInTheDocument();
		} );
	} );

	describe( 'in the Compact view', () => {
		it( 'shows only the headline, which opens the post on its own site and marks it as read', async () => {
			const { user, onClick } = renderCard( {}, { view: 'compact' } );
			expect( screen.queryByText( /We headed north/ ) ).not.toBeInTheDocument();
			expect( screen.queryByRole( 'button', { name: /comment/i } ) ).not.toBeInTheDocument();
			expect( screen.getByRole( 'img', { name: 'Unread' } ) ).toBeVisible();

			const headline = screen.getByRole( 'link', {
				name: `${ post.title } (opens in a new tab)`,
			} );
			expect( headline ).toHaveAttribute( 'href', post.URL );
			expect( headline ).toHaveAttribute( 'target', '_blank' );
			await user.click( headline );
			expect( onClick ).not.toHaveBeenCalled();
			expect( clickouts() ).toStrictEqual( [ [ 'card_title', 'click' ] ] );
			expect( markReaderPostsAsSeen ).toHaveBeenCalledExactlyOnceWith( isRead );
		} );

		it( 'shows the date instead of the time in a stream without day headings', () => {
			const date = '2019-04-12T12:00:00';
			const { update } = renderCard( { date }, { view: 'compact' } );
			expect( screen.getByRole( 'time' ) ).toHaveTextContent( '12:00' );
			update( { view: 'compact', streamKey: 'likes' } );
			expect( screen.getByRole( 'time' ) ).toHaveTextContent( 'Apr 2019' );
		} );

		it( 'opens a post with no address in the Reader', async () => {
			const { user, onClick } = renderCard( { URL: '' }, { view: 'compact' } );
			await user.click( screen.getByText( post.title ) );
			expect( onClick ).toHaveBeenCalledOnce();
		} );

		it( 'uses the excerpt as the headline of an untitled post', () => {
			renderCard( { title: '' }, { view: 'compact' } );
			expect(
				screen.getByRole( 'link', { name: `${ post.excerpt } (opens in a new tab)` } )
			).toBeVisible();
		} );
	} );

	describe( 'on its own site', () => {
		const image = {
			canonical_media: { src: 'https://example.com/lake.jpg', mediaType: 'image', alt: 'Lake' },
		};

		it.each( [
			[ 'Read on site', { use_excerpt: true }, 'Read on site', 'card_read_on_site' ],
			[ 'the image', image, 'Lake', 'card_image' ],
		] )( 'records clicks and middle-clicks on %s', async ( _, overrides, name, source ) => {
			const { user, onClick } = renderCard( overrides );
			const link = screen.getByRole( 'link', { name } );
			expect( link ).toHaveAttribute( 'href', post.URL );
			expect( link ).toHaveAttribute( 'target', '_blank' );

			await user.click( link );
			await middleClick( user, link );

			expect( clickouts() ).toStrictEqual( [
				[ source, 'click' ],
				[ `${ source }_with_modifier`, 'middle_click' ],
			] );
			expect( onClick ).not.toHaveBeenCalled();
			expect( opens() ).toHaveLength( 1 );
			expect( markReaderPostsAsSeen ).toHaveBeenCalledOnce();
		} );

		it( 'opens the post in Reader from the image when it has no address', async () => {
			const { user, onClick } = renderCard( { ...image, URL: '' } );
			expect( screen.queryByRole( 'link', { name: 'Lake' } ) ).not.toBeInTheDocument();
			await user.click( screen.getByRole( 'img', { name: 'Lake' } ) );
			expect( onClick ).toHaveBeenCalledOnce();
			expect( clickouts() ).toStrictEqual( [] );
		} );
	} );

	describe( 'inline', () => {
		const SECRET = 'abc123XYZ0';
		const content =
			'<p>See <a href="https://example.org/map">the map</a>.</p>' +
			`<iframe data-secret="${ SECRET }" title="Embed"></iframe>`;

		it( 'opens links in a new tab without opening the card', async () => {
			const { user, onClick } = renderCard( { content } );
			await user.click( readMore() );
			const link = screen.getByRole( 'link', { name: 'the map' } );
			expect( link ).toHaveAttribute( 'target', '_blank' );
			await user.click( link );
			expect( onClick ).not.toHaveBeenCalled();
			expect( clickouts() ).toStrictEqual( [] );
		} );

		it( 'resizes WordPress embeds until the post is collapsed', async () => {
			const { user } = renderCard( { content } );
			const isListening = ( spy ) => spy.mock.calls.filter( ( [ type ] ) => type === 'message' );
			const added = vi.spyOn( window, 'addEventListener' );
			const removed = vi.spyOn( window, 'removeEventListener' );
			await user.click( readMore() );

			const iframe = screen.getByTitle( 'Embed' );
			window.dispatchEvent(
				new MessageEvent( 'message', {
					data: { secret: SECRET, message: 'height', value: 300 },
					source: iframe.contentWindow,
				} )
			);
			expect( iframe ).toHaveAttribute( 'height', '300' );

			await user.click( showLess() );
			expect( isListening( added ) ).toHaveLength( 1 );
			expect( isListening( removed ) ).toHaveLength( 1 );
			expect( isListening( removed )[ 0 ][ 1 ] ).toBe( isListening( added )[ 0 ][ 1 ] );
			added.mockRestore();
			removed.mockRestore();
		} );
	} );

	describe( 'with content the card leaves out', () => {
		const featured = 'https://example.com/wp-content/uploads/cover.jpg';
		const withFeatured = {
			featured_image: featured,
			post_thumbnail: { URL: featured, width: 800, height: 600 },
		};
		const img = ( src, alt ) => `<img src="${ src }" alt="${ alt }" width="800" height="600" />`;
		const renderArticle = ( media, overrides = {} ) =>
			renderCard(
				runFastRules( {
					...post,
					excerpt: 'A short note.',
					content: `<p>A short note.</p>${ media }`,
					...overrides,
				} )
			);

		it.each( [
			[ 'audio', '<figure><audio src="https://example.com/a.mp3" controls></audio></figure>' ],
			[ 'video', '<figure><video src="https://example.com/a.mp4" controls></video></figure>' ],
			[ 'a table', '<figure><table><tbody><tr><td>One</td></tr></tbody></table></figure>' ],
			[ 'a pullquote', '<figure><blockquote><p>Quoted</p></blockquote></figure>' ],
			[
				'a caption',
				`<figure>${ img( featured, 'Cover' ) }<figcaption>At dawn</figcaption></figure>`,
			],
			[
				'a second image with the same path on another site',
				img( 'https://one.example.com/photo.jpg', 'One' ) +
					img( 'https://i0.wp.com/two.example.com/photo.jpg', 'Two' ),
			],
		] )( 'offers Read more for %s', ( _, media ) => {
			renderArticle( media );
			expect( readMore() ).toBeVisible();
		} );

		it.each( [
			[ 'its only image', '', {} ],
			[ 'a resized copy of the featured image', '-800x600', withFeatured ],
		] )( 'omits Read more when the card already shows %s', ( _, suffix, overrides ) => {
			const src = featured.replace( '.jpg', `${ suffix }.jpg` );
			renderArticle( `<figure>${ img( src, 'Cover' ) }</figure>`, overrides );
			expect( screen.getByRole( 'img', { name: 'Featured image' } ) ).toBeVisible();
			expect( screen.queryByRole( 'button', { name: 'Read more' } ) ).not.toBeInTheDocument();
		} );

		it.each( [
			[ 'has an uppercase extension', 'https://example.com/cover.JPG', 800, 600 ],
			[ 'has no extension', 'https://cdn.example.com/image/cover', 800, 600 ],
			[ 'has a tiny thumbnail', featured, 60, 40 ],
		] )(
			'shows each image once when the featured image %s',
			async ( _, featuredImage, width, height ) => {
				const { user, container } = renderArticle(
					`${ img( 'https://example.com/lake.jpg', 'Lake' ) }<p>${ 'More. '.repeat( 60 ) }</p>`,
					{ featured_image: featuredImage, post_thumbnail: { URL: featuredImage, width, height } }
				);
				expect( screen.getByRole( 'img', { name: 'Featured image' } ) ).toBeVisible();
				await user.click( readMore() );
				expect( screen.getByRole( 'img', { name: 'Lake' } ) ).toBeVisible();
				expect( container.querySelectorAll( 'img[src*="lake.jpg"]' ) ).toHaveLength( 1 );
			}
		);

		it( 'keeps a featured image that is not in the content when expanded', async () => {
			const { user } = renderArticle( img( 'https://example.com/lake.jpg', 'Lake' ), withFeatured );
			await user.click( readMore() );
			expect( screen.getByRole( 'img', { name: 'Lake' } ) ).toBeVisible();
			expect( screen.getByRole( 'img', { name: 'Featured image' } ) ).toBeVisible();
		} );
	} );
} );

describe( 'Saving a post from the Compact view', () => {
	const currentUser = { id: 1, user: { ID: 1 } };

	afterEach( () => nock.cleanAll() );

	it.each( [
		{ item: 'Save', endpoint: 'new', keys: [] },
		{ item: 'Unsave', endpoint: 'delete', keys: [ { feed_id: 3, feed_item_id: 4 } ] },
	] )( 'offers $item in the post’s menu', async ( { item, endpoint, keys } ) => {
		const api = nock( 'https://public-api.wordpress.com' );
		api.get( '/wpcom/v2/read/saved/keys' ).times( 2 ).reply( 200, { keys, total: keys.length } );
		const write = api
			.post( `/wpcom/v2/read/saved/${ endpoint }` )
			.reply( 200, { saved: endpoint === 'new', key: { feed_item_id: 4 }, total: 1 } );
		const { user } = renderCard( { is_external: true }, { view: 'compact', currentUser } );

		await user.click( screen.getByRole( 'button', { name: 'Toggle menu' } ) );
		const menuItem = await screen.findByRole( 'menuitem', { name: item } );
		await waitFor( () => expect( menuItem ).toBeEnabled() );
		await user.click( menuItem );

		await waitFor( () => expect( write.isDone() ).toBe( true ) );
	} );

	it( 'leaves saving to the action bar in the Summary view', async () => {
		const { user } = renderCard( {}, { view: 'summary', currentUser } );

		await user.click( screen.getByRole( 'button', { name: 'Toggle menu' } ) );

		expect( await screen.findByRole( 'menuitem', { name: 'Visit post' } ) ).toBeVisible();
		expect( screen.queryByRole( 'menuitem', { name: 'Save' } ) ).not.toBeInTheDocument();
	} );
} );
