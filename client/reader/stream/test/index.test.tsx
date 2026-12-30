/**
 * @vitest-environment jsdom
 */
import {
	getSiteSubscriptionsQueryKey,
	getStreamInfiniteQueryKey,
	type SiteSubscriptionsInfiniteData,
} from '@automattic/api-queries';
import page from '@automattic/calypso-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18n-calypso';
import nock from 'nock';
import { Provider } from 'react-redux';
import { applyMiddleware, createStore } from 'redux';
import { thunk as thunkMiddleware } from 'redux-thunk';
import { type Mock, vi } from 'vitest';
import { createPostCacheMiddleware } from 'calypso/reader/data/post/middleware';
import { ANALYTICS_EVENT_RECORD, NOTICE_CREATE } from 'calypso/state/action-types';
import Stream from '../index';
import type { SiteSubscriptionItem } from '@automattic/api-core';
import type { ReactNode } from 'react';

vi.mock( 'calypso/reader/stream/post-lifecycle', async () => {
	const ReactLib = await vi.importActual< typeof import( 'react' ) >( 'react' );
	return {
		default: class PostLifecycle extends ReactLib.Component< {
			postKey: { postId: number };
			isSelected: boolean;
			view: string;
			handleClick: ( args: Record< string, unknown > ) => void;
		} > {
			render() {
				if ( 'isPromptBlock' in this.props.postKey ) {
					return <div data-testid="prompt-block" />;
				}
				if ( 'isRecommendationBlock' in this.props.postKey ) {
					return <div data-testid="recommendation-block" />;
				}
				return (
					// eslint-disable-next-line jsx-a11y/click-events-have-key-events
					<div
						data-testid={ `post-${ this.props.postKey.postId }` }
						className={ `card ${
							this.props.view === 'compact' ? 'reader-post-card is-headline' : 'is-stream-post'
						}${ this.props.isSelected ? ' is-selected' : '' }` }
						onClick={ () => this.props.handleClick( {} ) }
						role="button"
						tabIndex={ 0 }
					>
						<a href="#site">Site</a>
						<span className={ this.props.postKey.postId === 20 ? undefined : 'stream-post__title' }>
							<a
								href="#post"
								className={
									this.props.postKey.postId === 20 ? undefined : 'reader-post-card__title-link'
								}
								data-testid={ `post-${ this.props.postKey.postId }-link` }
							>
								link
							</a>
						</span>
						<button
							type="button"
							data-testid={ `post-${ this.props.postKey.postId }-comments` }
							onClick={ ( event ) => {
								event.stopPropagation();
								this.props.handleClick( { comments: true } );
							} }
						>
							comments
						</button>
					</div>
				);
			}
		},
	};
} );
vi.mock( 'calypso/reader/stream/post-placeholder', () => ( {
	default: function PostPlaceholder() {
		return <div data-testid="post-placeholder" />;
	},
} ) );
vi.mock( 'calypso/reader/components/reader-main', () => ( {
	default: function ReaderMain( { children }: { children: ReactNode } ) {
		return <div data-testid="reader-main">{ children }</div>;
	},
} ) );
vi.mock( 'calypso/lib/with-dimensions', () => ( {
	default: ( Component: React.ComponentType ) => Component,
} ) );
vi.mock( 'calypso/components/infinite-list', async () => {
	const ReactLib = await vi.importActual< typeof import( 'react' ) >( 'react' );
	return {
		default: class InfiniteList extends ReactLib.Component< {
			items: Array< { postId: number } >;
			fetchingNextPage?: boolean;
			// Mirror the real signature: the third argument is the callback ref the
			// list hands to consumers so they can register their item's DOM node.
			renderItem: (
				postKey: { postId: number },
				idx: number,
				registerItemRef: ( node: HTMLElement | null ) => void
			) => ReactNode;
			renderLoadingPlaceholders?: () => ReactNode;
		} > {
			containerRef = ReactLib.createRef< HTMLDivElement >();
			itemRefs = new Map< number, HTMLElement >();
			scrollToTop = vi.fn();
			getVisibleItemIndexes = vi.fn( () => [] );
			getDOMNode = () => this.containerRef.current;

			setItemRef = ( key: number ) => ( node: HTMLElement | null ) => {
				if ( node ) {
					this.itemRefs.set( key, node );
				} else {
					this.itemRefs.delete( key );
				}
			};

			render() {
				const { items, fetchingNextPage, renderItem, renderLoadingPlaceholders } = this.props;
				const showPlaceholders = items.length === 0 && fetchingNextPage;
				return (
					<div
						ref={ this.containerRef }
						data-testid="infinite-list"
						style={ { overflowY: 'auto' } }
					>
						{ showPlaceholders
							? renderLoadingPlaceholders?.()
							: items.map( ( item, idx ) => (
									<div key={ idx }>{ renderItem( item, idx, this.setItemRef( idx ) ) }</div>
								) ) }
					</div>
				);
			}
		},
	};
} );
vi.mock( '@automattic/calypso-router', () => {
	const replace = vi.fn();
	const fn = vi.fn() as Mock & { replace: Mock; show: Mock };
	fn.replace = replace;
	fn.show = vi.fn();
	return { __esModule: true, default: fn };
} );

const BASE = 'https://public-api.wordpress.com';
const LIKES_PATH = '/rest/v1.2/read/liked';
const originalScrollTo = window.scrollTo;
const originalIntersectionObserver = ( window as unknown as { IntersectionObserver?: unknown } )
	.IntersectionObserver;

class IntersectionObserverStub {
	observe = vi.fn();
	unobserve = vi.fn();
	disconnect = vi.fn();
	takeRecords = vi.fn( () => [] );
	root = null;
	rootMargin = '';
	thresholds: number[] = [];
}

beforeAll( () => {
	Object.defineProperty( window, 'scrollTo', { writable: true, value: vi.fn() } );
	// `<SectionNav>` (rendered in narrow-viewport layouts) installs an
	// IntersectionObserver to detect tab overflow; jsdom doesn't ship one.
	( window as unknown as { IntersectionObserver: unknown } ).IntersectionObserver =
		IntersectionObserverStub;
} );

afterAll( () => {
	Object.defineProperty( window, 'scrollTo', { writable: true, value: originalScrollTo } );
	( window as unknown as { IntersectionObserver: unknown } ).IntersectionObserver =
		originalIntersectionObserver;
} );

afterEach( () => {
	nock.cleanAll();
} );

interface ApiPost {
	ID: number;
	site_ID: number;
	URL?: string;
	date?: string;
	date_liked?: string;
	i_like?: boolean;
	like_count?: number;
	railcar?: Record< string, unknown >;
	tags?: Record< string, unknown >;
	metadata?: Array< { key: string; value: string } >;
}

function apiPost( id: number, overrides: Partial< ApiPost > = {} ): ApiPost {
	return {
		ID: id,
		site_ID: 100,
		URL: `https://example.com/post-${ id }`,
		date_liked: `2026-04-${ String( id ).padStart( 2, '0' ) }T00:00:00Z`,
		...overrides,
	};
}

function makeQueryClient() {
	return new QueryClient( { defaultOptions: { queries: { retry: false } } } );
}

function makeSiteSubscriptionsData(
	subscriptions: SiteSubscriptionItem[],
	totalCount = subscriptions.length
): SiteSubscriptionsInfiniteData {
	return {
		pages: [
			{
				subscriptions,
				totalCount,
				page: 1,
				number: 200,
			},
		],
		pageParams: [ 1 ],
	};
}

const baseState = {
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

const compactState = { preferences: { remoteValues: { reader_view: 'compact' } } };

const subscribedSites = [ { feed_ID: 1, is_following: true } ];

function seedSiteSubscriptionsQuery(
	queryClient: QueryClient,
	followItems: Partial< SiteSubscriptionItem >[] = []
) {
	const items = followItems.map(
		( item ) =>
			( {
				...item,
				URL: item.URL ?? '',
				feed_URL: item.feed_URL ?? '',
				is_following: Boolean( item.is_following ),
			} ) as SiteSubscriptionItem
	);
	queryClient.setQueryData( getSiteSubscriptionsQueryKey(), makeSiteSubscriptionsData( items ) );
}

function renderStream(
	extraProps: Record< string, unknown > = {},
	initialStateOverride = {},
	queryClient = makeQueryClient(),
	followItems: Partial< SiteSubscriptionItem >[] = []
) {
	const actions: unknown[] = [];
	const actionRecorder = () => ( next: ( action: unknown ) => unknown ) => ( action: unknown ) => {
		actions.push( action );
		return next( action );
	};
	const seedState = { ...baseState, ...initialStateOverride };
	seedSiteSubscriptionsQuery( queryClient, followItems );
	// `<Stream>` keeps post selection in the React Query cache (see
	// `useStreamPostKeySelection`); only thunks like `likePost` need to dispatch
	// against the store, so a passthrough reducer is enough.
	const store = createStore(
		( state = seedState ) => state,
		seedState,
		applyMiddleware(
			actionRecorder,
			thunkMiddleware,
			createPostCacheMiddleware( () => queryClient )
		)
	);
	const utils = render(
		<QueryClientProvider client={ queryClient }>
			<Provider store={ store }>
				<Stream streamKey="likes" trackScrollPage={ vi.fn() } { ...extraProps } />
			</Provider>
		</QueryClientProvider>
	);
	return { ...utils, store, queryClient, actions };
}

function mockFeedEndpoint( posts: ApiPost[] ) {
	return nock( BASE )
		.get( '/rest/v1.2/read/feed/1/posts' )
		.query( true )
		.reply( 200, { posts, date_range: { after: null, before: null } } );
}

function mockLikesEndpoint( posts: ApiPost[], dateAfter: string | null = null ) {
	return nock( BASE )
		.get( LIKES_PATH )
		.query( true )
		.reply( 200, {
			posts,
			date_range: { after: dateAfter, before: null },
		} );
}

describe( 'Stream — render states', () => {
	it( 'renders skeleton placeholders during the initial fetch', async () => {
		nock( BASE )
			.get( LIKES_PATH )
			.query( true )
			.delay( 200 )
			.reply( 200, { posts: [], date_range: { after: null, before: null } } );

		renderStream();

		await waitFor( () =>
			expect( screen.queryAllByTestId( 'post-placeholder' ).length ).toBeGreaterThan( 0 )
		);
	} );

	it( 'forces skeleton placeholders when forcePlaceholders is true', async () => {
		mockLikesEndpoint( [ apiPost( 10 ) ] );
		renderStream( { forcePlaceholders: true } );

		await waitFor( () =>
			expect( screen.queryAllByTestId( 'post-placeholder' ).length ).toBeGreaterThan( 0 )
		);
		expect( screen.queryByTestId( 'post-10' ) ).not.toBeInTheDocument();
	} );

	it( 'renders the empty state when the API returns no posts', async () => {
		mockLikesEndpoint( [] );
		const emptyContent = vi.fn( () => <div data-testid="empty">no posts</div> );

		renderStream( { emptyContent } );

		await waitFor( () => expect( screen.getByTestId( 'empty' ) ).toBeVisible() );
		expect( emptyContent ).toHaveBeenCalled();
	} );

	const dayHeadings = () =>
		screen.queryAllByRole( 'heading', { level: 2 } ).map( ( heading ) => heading.textContent );

	it( 'groups posts under a heading per day in the Compact view only', async () => {
		const posts = [
			apiPost( 12, { date: '2026-04-12T12:00:00' } ),
			apiPost( 11, { date: '2026-04-12T10:00:00' } ),
			apiPost( 10, { date: '2026-04-10T12:00:00' } ),
		];
		mockFeedEndpoint( posts );
		const { unmount } = renderStream( { streamKey: 'feed:1' }, compactState );
		await waitFor( () => expect( screen.getByTestId( 'post-10' ) ).toBeVisible() );
		expect( dayHeadings() ).toEqual( [ 'April 12, 2026', 'April 10, 2026' ] );
		unmount();

		mockFeedEndpoint( posts );
		renderStream( { streamKey: 'feed:1' } );
		await waitFor( () => expect( screen.getByTestId( 'post-10' ) ).toBeVisible() );
		expect( dayHeadings() ).toEqual( [] );
	} );

	const crossPost = ( originalUrl: string ) => ( {
		tags: { 'p2-xpost': {} },
		metadata: [ { key: '_xpost_original_permalink', value: originalUrl } ],
	} );

	it( 'leaves out cross-posted comments in the Compact view only', async () => {
		const posts = [
			apiPost( 12, {
				date: '2026-04-12T12:00:00',
				...crossPost( 'https://a.example.com/post/#comment-5' ),
			} ),
			apiPost( 11, {
				date: '2026-04-11T12:00:00',
				...crossPost( 'https://a.example.com/another-post/' ),
			} ),
			apiPost( 10, { date: '2026-04-10T12:00:00' } ),
		];
		mockFeedEndpoint( posts );
		const { unmount } = renderStream( { streamKey: 'feed:1' }, compactState );
		await waitFor( () => expect( screen.getByTestId( 'post-10' ) ).toBeVisible() );
		expect( screen.getByTestId( 'post-11' ) ).toBeVisible();
		expect( screen.queryByTestId( 'post-12' ) ).not.toBeInTheDocument();
		expect( dayHeadings() ).toEqual( [ 'April 11, 2026', 'April 10, 2026' ] );
		unmount();

		mockFeedEndpoint( posts );
		renderStream( { streamKey: 'feed:1' } );
		await waitFor( () => expect( screen.getByTestId( 'post-12' ) ).toBeVisible() );
	} );

	it( 'keeps a cross-posted post that follows a comment on the same post in the Compact view', async () => {
		const original = 'https://a.example.com/post/';
		const originalIds = [ { key: 'xpost_origin', value: '5:6' } ];
		const xPost = ( id: number, url: string ) => {
			const { tags, metadata } = crossPost( url );
			return apiPost( id, { tags, metadata: [ ...metadata, ...originalIds ] } );
		};
		const posts = [ xPost( 12, `${ original }#comment-5` ), xPost( 11, original ), apiPost( 10 ) ];
		mockFeedEndpoint( posts );
		const { unmount } = renderStream( { streamKey: 'feed:1' }, compactState );
		await waitFor( () => expect( screen.getByTestId( 'post-11' ) ).toBeVisible() );
		expect( screen.queryByTestId( 'post-12' ) ).not.toBeInTheDocument();
		unmount();

		mockFeedEndpoint( posts );
		renderStream( { streamKey: 'feed:1' } );
		await waitFor( () => expect( screen.getByTestId( 'post-12' ) ).toBeVisible() );
		expect( screen.queryByTestId( 'post-11' ) ).not.toBeInTheDocument();
	} );

	it( 'does not open a selected comment with V once the Compact view hides it', async () => {
		const open = vi.spyOn( window, 'open' ).mockReturnValue( null );
		const queryClient = makeQueryClient();
		const posts = [
			apiPost( 12, crossPost( 'https://a.example.com/post/#comment-5' ) ),
			apiPost( 10 ),
		];
		mockFeedEndpoint( posts );
		const { unmount } = renderStream( { streamKey: 'feed:1' }, {}, queryClient );
		fireEvent.click( await screen.findByTestId( 'post-12' ) );
		await waitFor( () => expect( screen.getByTestId( 'post-12' ) ).toHaveClass( 'is-selected' ) );
		fireEvent.keyDown( document, { key: 'v' } );
		expect( open ).toHaveBeenCalledTimes( 1 );
		unmount();

		mockFeedEndpoint( posts );
		renderStream( { streamKey: 'feed:1' }, compactState, queryClient );
		await waitFor( () => expect( screen.getByTestId( 'post-10' ) ).toBeVisible() );
		fireEvent.keyDown( document, { key: 'v' } );
		expect( open ).toHaveBeenCalledTimes( 1 );
		open.mockRestore();
	} );

	it( 'has no day headings in a stream that is not in order of publish date', async () => {
		mockLikesEndpoint( [ apiPost( 12 ), apiPost( 10 ) ] );
		renderStream( {}, compactState );
		await waitFor( () => expect( screen.getByTestId( 'post-10' ) ).toBeVisible() );
		expect( screen.getByTestId( 'post-10' ) ).toHaveClass( 'is-headline' );
		expect( dayHeadings() ).toEqual( [] );
	} );

	it( 'keeps the cards of a preview when another view is selected', async () => {
		mockLikesEndpoint( [ apiPost( 10 ) ] );
		renderStream( { useCompactCards: true }, compactState );
		await waitFor( () => expect( screen.getByTestId( 'post-10' ) ).toBeVisible() );
		expect( screen.getByTestId( 'post-10' ) ).not.toHaveClass( 'is-headline' );
	} );

	it( 'shows the day headings in the selected language', async () => {
		const getLocaleSlug = vi.spyOn( i18n, 'getLocaleSlug' ).mockReturnValue( 'de' );
		mockFeedEndpoint( [ apiPost( 10, { date: '2026-04-10T12:00:00' } ) ] );
		renderStream( { streamKey: 'feed:1' }, compactState );
		expect( await screen.findByRole( 'heading', { name: '10. April 2026' } ) ).toBeVisible();
		getLocaleSlug.mockRestore();
	} );

	it( 'renders the default empty content when emptyContent is not provided', async () => {
		mockLikesEndpoint( [] );
		renderStream();

		await waitFor( () => expect( screen.getByText( "You're all caught up." ) ).toBeVisible() );
		expect( screen.getByText( 'No new posts.' ) ).toBeVisible();
	} );

	it( 'renders stream sidebar in wide layout, including empty state', async () => {
		// The named `Stream` export takes `width` directly; the default export
		// gets it injected via `withDimensions`. Pass it inline to flip into the
		// two-column layout for this case.
		mockLikesEndpoint( [] );
		renderStream( {
			wideLayout: true,
			width: 1200,
			streamSidebar: () => <div data-testid="stream-sidebar">sidebar</div>,
		} );

		await waitFor( () => expect( screen.getByText( "You're all caught up." ) ).toBeVisible() );
		expect( screen.getByTestId( 'stream-sidebar' ) ).toBeVisible();
	} );

	it( 'renders posts once the API responds', async () => {
		mockLikesEndpoint( [ apiPost( 10 ), apiPost( 20 ) ] );
		renderStream();

		await waitFor( () => expect( screen.getByTestId( 'post-10' ) ).toBeVisible() );
		expect( screen.getByTestId( 'post-20' ) ).toBeVisible();
	} );

	it( 'records railcar render events from the stream container', async () => {
		nock( BASE )
			.get( LIKES_PATH )
			.query( true )
			.reply( 200, {
				posts: [ apiPost( 10, { railcar: { railcar: 'railcar-10' } } ) ],
				algorithm: 'railcar-test',
				date_range: { after: null, before: null },
			} );
		const { actions } = renderStream();

		await waitFor( () => expect( screen.getByTestId( 'post-10' ) ).toBeVisible() );
		await waitFor( () =>
			expect( actions ).toEqual(
				expect.arrayContaining( [
					expect.objectContaining( {
						type: ANALYTICS_EVENT_RECORD,
						meta: expect.objectContaining( {
							analytics: expect.arrayContaining( [
								expect.objectContaining( {
									payload: expect.objectContaining( {
										name: 'calypso_traintracks_render',
										properties: { railcar: 'railcar-10' },
									} ),
								} ),
							] ),
						} ),
					} ),
				] )
			)
		);
	} );

	it( 'passes comment click args through to full-post navigation', async () => {
		mockLikesEndpoint( [ apiPost( 10 ) ] );
		renderStream();

		await waitFor( () => expect( screen.getByTestId( 'post-10' ) ).toBeVisible() );
		fireEvent.click( screen.getByTestId( 'post-10-comments' ) );

		await waitFor( () =>
			expect( page ).toHaveBeenCalledWith( '/reader/blogs/100/posts/10#comments' )
		);
	} );

	it( 'injects prompt blocks into long streams', async () => {
		mockLikesEndpoint( Array.from( { length: 11 }, ( _, index ) => apiPost( index + 1 ) ) );
		renderStream( {}, {}, undefined, subscribedSites );

		await waitFor( () => expect( screen.getByTestId( 'post-11' ) ).toBeVisible() );
		expect( screen.getByTestId( 'prompt-block' ) ).toBeVisible();
	} );

	it( 'injects recommendation blocks when a recommendation stream is supplied', async () => {
		mockLikesEndpoint( [ apiPost( 1 ), apiPost( 2 ), apiPost( 3 ), apiPost( 4 ), apiPost( 5 ) ] );
		nock( BASE )
			.get( '/rest/v1.2/read/recommendations/posts' )
			.query( true )
			.reply( 200, {
				posts: [ apiPost( 101 ), apiPost( 102 ) ],
				date_range: { after: null, before: null },
			} );
		renderStream(
			{ recsStreamKey: 'custom_recs_posts_with_images' },
			{},
			undefined,
			subscribedSites
		);

		await waitFor( () => expect( screen.getByTestId( 'recommendation-block' ) ).toBeVisible() );
	} );

	it( 'renders the error state when the API fails', async () => {
		nock( BASE ).get( LIKES_PATH ).query( true ).reply( 500, { error: 'kaboom' } );
		renderStream();

		await waitFor( () =>
			expect( screen.queryByTestId( 'infinite-list' ) ).not.toBeInTheDocument()
		);
	} );

	it( 'no post carries the selected class on first paint', async () => {
		mockLikesEndpoint( [ apiPost( 10 ), apiPost( 20 ) ] );
		renderStream();

		await waitFor( () => expect( screen.getByTestId( 'post-10' ) ).toBeVisible() );
		expect( screen.getByTestId( 'post-10' ) ).not.toHaveClass( 'is-selected' );
		expect( screen.getByTestId( 'post-20' ) ).not.toHaveClass( 'is-selected' );
	} );
} );

describe( 'Stream — keyboard navigation', () => {
	async function setupAndSelectFirst( state = {} ) {
		mockLikesEndpoint( [ apiPost( 10 ), apiPost( 20 ), apiPost( 30 ) ] );
		const utils = renderStream( {}, state );
		await waitFor( () => expect( utils.getByTestId( 'post-10' ) ).toBeVisible() );
		fireEvent.click( utils.getByTestId( 'post-10' ) );
		await waitFor( () => expect( utils.getByTestId( 'post-10' ) ).toHaveClass( 'is-selected' ) );
		return utils;
	}

	it( 'leaves Enter on a focused link to the browser without opening the Reader post', async () => {
		await setupAndSelectFirst();
		const link = screen.getAllByRole( 'link', { name: 'link' } )[ 0 ];
		expect( link ).toHaveFocus();
		vi.mocked( page ).mockClear();

		expect( fireEvent.keyDown( link, { key: 'Enter' } ) ).toBe( true );
		expect( page ).not.toHaveBeenCalled();
	} );

	it.each( [ 'summary', 'compact' ] )(
		'focuses a keyboard-selected titleless card and opens its post with Enter in the %s view',
		async ( view ) => {
			await setupAndSelectFirst( { preferences: { remoteValues: { reader_view: view } } } );
			fireEvent.keyDown( document, { key: 'j' } );
			await waitFor( () => expect( screen.getByTestId( 'post-20' ) ).toHaveFocus() );
			vi.mocked( page ).mockClear();
			fireEvent.keyDown( screen.getByTestId( 'post-20' ), { key: 'Enter' } );
			expect( page ).toHaveBeenCalled();
		}
	);

	it( 'preserves a deliberately focused byline link on a titleless card', async () => {
		const user = userEvent.setup();
		await setupAndSelectFirst();
		fireEvent.keyDown( document, { key: 'j' } );
		await waitFor( () => expect( screen.getByTestId( 'post-20' ) ).toHaveFocus() );
		await user.tab();
		const link = screen.getByTestId( 'post-20' ).querySelector( 'a' );
		expect( link ).toHaveFocus();
		vi.mocked( page ).mockClear();
		expect( fireEvent.keyDown( link!, { key: 'Enter' } ) ).toBe( true );
		expect( page ).not.toHaveBeenCalled();
	} );

	it( 'j moves the selection forward', async () => {
		const { getByTestId } = await setupAndSelectFirst();
		fireEvent.keyDown( document, { key: 'j' } );
		await waitFor( () => expect( getByTestId( 'post-20' ) ).toHaveClass( 'is-selected' ) );
		expect( getByTestId( 'post-10' ) ).not.toHaveClass( 'is-selected' );
		expect( getByTestId( 'post-30' ) ).not.toHaveClass( 'is-selected' );
	} );

	it( 'j advances the selection when the stream scrolls with the window', async () => {
		// Regression test: when no ancestor is a scroll container the stream's
		// `listContext` resolves to `false`, and `false?.querySelector` throws a
		// TypeError instead of short-circuiting — `j` must still advance the
		// selection by querying the list's own DOM node.
		const origGetComputedStyle = window.getComputedStyle.bind( window );
		const spy = vi.spyOn( window, 'getComputedStyle' ).mockImplementation( ( el, pseudo ) => {
			const style = origGetComputedStyle( el, pseudo );
			if ( el instanceof HTMLElement && el.dataset.testid === 'infinite-list' ) {
				return { ...style, overflowY: 'visible' } as CSSStyleDeclaration;
			}
			return style;
		} );

		try {
			const { getByTestId } = await setupAndSelectFirst();
			fireEvent.keyDown( document, { key: 'j' } );
			await waitFor( () => expect( getByTestId( 'post-20' ) ).toHaveClass( 'is-selected' ) );
		} finally {
			spy.mockRestore();
		}
	} );

	it( 'ArrowRight is an alias for j', async () => {
		const { getByTestId } = await setupAndSelectFirst();
		fireEvent.keyDown( document, { key: 'ArrowRight' } );
		await waitFor( () => expect( getByTestId( 'post-20' ) ).toHaveClass( 'is-selected' ) );
	} );

	it( 'k moves the selection backward', async () => {
		const { getByTestId } = await setupAndSelectFirst();
		fireEvent.keyDown( document, { key: 'j' } );
		await waitFor( () => expect( getByTestId( 'post-20' ) ).toHaveClass( 'is-selected' ) );
		fireEvent.keyDown( document, { key: 'k' } );
		await waitFor( () => expect( getByTestId( 'post-10' ) ).toHaveClass( 'is-selected' ) );
	} );

	it( 'l toggles the selected post like state from the seeded Reader post likes data', async () => {
		mockLikesEndpoint( [ apiPost( 10, { i_like: true, like_count: 72 } ) ] );
		const unlikeScope = nock( BASE )
			.post( '/rest/v1.1/sites/100/posts/10/likes/mine/delete', {} )
			.query( { source: 'reader' } )
			.reply( 200, {
				success: true,
				like_count: '71',
				liker: { ID: 1, login: 'alice' },
			} );
		nock( BASE ).get( '/rest/v1.1/sites/100/posts/10/likes' ).reply( 200, {
			found: 71,
			i_like: false,
			likes: [],
		} );

		const { getByTestId, queryClient } = renderStream();
		await waitFor( () => expect( getByTestId( 'post-10' ) ).toBeVisible() );
		fireEvent.click( getByTestId( 'post-10' ) );
		await waitFor( () => expect( getByTestId( 'post-10' ) ).toHaveClass( 'is-selected' ) );

		fireEvent.keyDown( document, { key: 'l' } );

		await waitFor( () =>
			expect( queryClient.getQueryData( [ 'sites', 100, 'posts', 10, 'likes' ] ) ).toMatchObject( {
				found: 71,
				iLike: false,
			} )
		);
		await waitFor( () => expect( unlikeScope.isDone() ).toBe( true ) );
	} );

	it( 'does not toggle like from a Redux-only selected post', async () => {
		mockLikesEndpoint( [] );
		const unlikeScope = nock( BASE )
			.post( '/rest/v1.1/sites/100/posts/10/likes/mine/delete', {} )
			.query( { source: 'reader' } )
			.reply( 200, { success: true } );
		const queryClient = makeQueryClient();
		queryClient.setQueryData( [ 'read', 'stream', 'selected', 'likes', null ], {
			blogId: 100,
			postId: 10,
		} );

		renderStream(
			{},
			{
				reader: {
					...baseState.reader,
					posts: {
						items: {
							'global-10': {
								ID: 10,
								site_ID: 100,
								global_ID: 'global-10',
								i_like: true,
							},
						},
					},
				},
			},
			queryClient
		);
		await waitFor( () => expect( screen.getByText( "You're all caught up." ) ).toBeVisible() );

		fireEvent.keyDown( document, { key: 'l' } );
		await new Promise( ( resolve ) => setTimeout( resolve, 50 ) );

		expect( unlikeScope.isDone() ).toBe( false );
	} );
} );

describe( 'Stream — failure after posts have loaded', () => {
	const streamQueryKey = getStreamInfiniteQueryKey( {
		streamKey: 'likes',
		feedId: null,
		localeSlug: null,
		startDate: null,
	} );

	function mockLikesFailure() {
		return nock( BASE )
			.get( LIKES_PATH )
			.query( ( q: Record< string, string | string[] | undefined > ) => q.number === '4' )
			.reply( 500, { error: 'kaboom', message: 'Stream unavailable' } );
	}

	async function renderThenFail() {
		mockLikesEndpoint( [ apiPost( 10 ), apiPost( 20 ) ] );
		const utils = renderStream();
		await waitFor( () => expect( screen.getByTestId( 'post-10' ) ).toBeVisible() );

		mockLikesFailure();
		await act( async () => {
			await utils.queryClient.refetchQueries( { queryKey: streamQueryKey } );
		} );
		// `refetchQueries` resolves before the observer notification reaches the
		// component, so assertions have to wait for the error to actually land.
		await waitFor( () =>
			expect( utils.queryClient.getQueryState( streamQueryKey )?.status ).toBe( 'error' )
		);
		return utils;
	}

	it( 'keeps the loaded posts on screen instead of swapping in the error state', async () => {
		const { actions } = await renderThenFail();

		// The notice is the observable signal that the container processed the error; without it the list could be intact simply because nothing failed.
		await waitFor( () =>
			expect(
				actions.find( ( action ) => ( action as { type?: string } ).type === NOTICE_CREATE )
			).toMatchObject( {
				notice: { status: 'is-error', text: 'Stream error: Stream unavailable' },
			} )
		);

		expect( screen.getByTestId( 'infinite-list' ) ).toBeVisible();
		expect( screen.getByTestId( 'post-10' ) ).toBeVisible();
		expect( screen.getByTestId( 'post-20' ) ).toBeVisible();
	} );
} );
