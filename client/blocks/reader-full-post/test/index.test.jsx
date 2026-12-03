/**
 * @vitest-environment jsdom
 */
import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createStore } from 'redux';
import { vi } from 'vitest';
import { usePostCommentsApiDisabled } from 'calypso/reader/data/comments';
import { usePost } from 'calypso/reader/data/post';
import { useStreamPostKeySelection } from 'calypso/reader/stream/use-stream-post-key-selection';
import { FullPostView, mapStateToFullPostProps, withFullPostNavigation } from '../index';

vi.mock( 'calypso/reader/data/comments', () => ( {
	usePostCommentsApiDisabled: vi.fn(),
} ) );

vi.mock( 'calypso/reader/data/post', () => ( {
	usePost: vi.fn(),
} ) );

vi.mock( 'calypso/reader/stream/use-stream-post-key-selection', () => ( {
	useStreamPostKeySelection: vi.fn(),
} ) );

// The seen gate reads React Query caches these tests don't provide.
vi.mock( 'calypso/reader/data/seen-posts', () => ( {
	useCanMarkSeen: vi.fn( () => false ),
	withSeenPostsMutations: ( WrappedComponent ) => WrappedComponent,
} ) );

vi.mock( 'calypso/reader/stats', () => ( {
	recordAction: vi.fn(),
	recordGaEvent: vi.fn(),
	recordTrackForPost: vi.fn(),
} ) );

// Mock the entire FullPostView component to focus on the specific logic we're testing
const MockFullPostView = ( { commentsApiDisabled, shouldShowComments } ) => {
	const post = { ID: 123, site_ID: 456 };

	return (
		<div>
			{ /* This mimics the logic from the actual component */ }
			{ ! commentsApiDisabled && shouldShowComments( post ) && (
				<div data-testid="comments">Comments Component</div>
			) }
			{ /* This mimics the ReaderPostActions logic */ }
			{ ! commentsApiDisabled && <div data-testid="comment-button">Comment Button</div> }
		</div>
	);
};

// Simple mock store
const createMockStore = () => {
	const reducer = ( state = {} ) => state;
	return createStore( reducer );
};

const fullPostState = {
	route: { path: { current: '/reader/blogs/100/posts/1' } },
	ui: { appBanner: {}, section: {}, selectedSiteId: null },
	reader: {
		feeds: { items: {} },
		sites: { items: {} },
	},
};

describe( 'mapStateToFullPostProps', () => {
	it( 'returns a pending post when no post prop exists', () => {
		const props = mapStateToFullPostProps( fullPostState, {
			blogId: 100,
			postId: 1,
		} );

		expect( props.post ).toEqual( { _state: 'pending' } );
	} );

	it( 'uses cached post props for referral posts', () => {
		const referralPost = {
			ID: 2,
			site_ID: 100,
			global_ID: 'referral-global',
			title: 'Cached referral',
		};

		const props = mapStateToFullPostProps( fullPostState, {
			blogId: 100,
			postId: 1,
			referral: { blogId: 100, postId: 2 },
			referralPost,
		} );

		expect( props.referralPost ).toBe( referralPost );
	} );

	it( 'passes feed props without mutating Redux state', () => {
		const feed = {
			feed_ID: 200,
			name: 'External feed',
		};

		const props = mapStateToFullPostProps( fullPostState, {
			feedId: 200,
			postId: 1,
			post: { ID: 1, site_ID: 2, is_external: true },
			feed,
		} );

		expect( props.feed ).toEqual( {
			feed_ID: 200,
			name: 'External feed',
		} );
		expect( props.feed ).toBe( feed );
		expect( feed ).toEqual( {
			feed_ID: 200,
			name: 'External feed',
		} );
	} );
} );

describe( 'withFullPostNavigation', () => {
	beforeEach( () => {
		usePostCommentsApiDisabled.mockReturnValue( false );
		usePost.mockImplementation( ( postKey ) => ( {
			data: postKey?.postId ? { ID: postKey.postId, site_ID: postKey.blogId } : undefined,
		} ) );
		useStreamPostKeySelection.mockReturnValue( {
			previousPostKey: { blogId: 100, postId: 1 },
			nextPostKey: { blogId: 100, postId: 3 },
		} );
	} );

	it( 'resolves current, referral, previous, and next posts from Reader post queries', () => {
		const WrappedComponent = vi.fn( () => <div data-testid="wrapped-full-post" /> );
		const FullPostNavigation = withFullPostNavigation( WrappedComponent );
		const store = createStore( ( state = {} ) => state, {
			readerUi: { currentStream: 'following' },
			ui: { language: { localeSlug: 'en' } },
		} );

		render(
			<Provider store={ store }>
				<FullPostNavigation blogId="100" postId="2" referral={ { blogId: 100, postId: 9 } } />
			</Provider>
		);

		expect( useStreamPostKeySelection ).toHaveBeenCalledWith( {
			streamKey: 'following',
			localeSlug: null,
			currentPostKey: { blogId: 100, postId: 2 },
		} );
		expect( usePost ).toHaveBeenCalledWith( { blogId: 100, postId: 2 } );
		expect( usePost ).toHaveBeenCalledWith( { blogId: 100, postId: 9 } );
		expect( usePost ).toHaveBeenCalledWith( { blogId: 100, postId: 1 } );
		expect( usePost ).toHaveBeenCalledWith( { blogId: 100, postId: 3 } );
		expect( usePostCommentsApiDisabled ).toHaveBeenCalledWith(
			{ siteId: 100, postId: 2 },
			{ enabled: true }
		);
		expect( WrappedComponent ).toHaveBeenCalled();
		expect( WrappedComponent.mock.calls[ 0 ][ 0 ] ).toEqual(
			expect.objectContaining( {
				post: { ID: 2, site_ID: 100 },
				referralPost: { ID: 9, site_ID: 100 },
				commentsApiDisabled: false,
				previousPost: { ID: 1, site_ID: 100 },
				nextPost: { ID: 3, site_ID: 100 },
			} )
		);
	} );

	it( 'links a saved snapshot neighbor to the page it was saved from', () => {
		const snapshotUrl = 'https://example.com/saved-page';
		useStreamPostKeySelection.mockReturnValue( {
			previousPostKey: { snapshotId: 'url-save-1', url: snapshotUrl },
			nextPostKey: { blogId: 100, postId: 3 },
		} );
		const WrappedComponent = vi.fn( () => <div data-testid="wrapped-full-post" /> );
		const FullPostNavigation = withFullPostNavigation( WrappedComponent );
		const store = createStore( ( state = {} ) => state, {
			readerUi: { currentStream: 'saved' },
			ui: { language: { localeSlug: 'en' } },
		} );

		render(
			<Provider store={ store }>
				<FullPostNavigation blogId="100" postId="2" />
			</Provider>
		);

		expect( WrappedComponent.mock.calls[ 0 ][ 0 ] ).toEqual(
			expect.objectContaining( {
				previousPostUrl: snapshotUrl,
				nextPostUrl: '/reader/blogs/100/posts/3',
			} )
		);
	} );

	it( 'does not link a saved snapshot neighbor to a URL that is not http or https', () => {
		useStreamPostKeySelection.mockReturnValue( {
			previousPostKey: { snapshotId: 'url-save-1', url: 'javascript:alert(1)' },
			nextPostKey: null,
		} );
		const WrappedComponent = vi.fn( () => <div data-testid="wrapped-full-post" /> );
		const FullPostNavigation = withFullPostNavigation( WrappedComponent );
		const store = createStore( ( state = {} ) => state, {
			readerUi: { currentStream: 'saved' },
			ui: { language: { localeSlug: 'en' } },
		} );

		render(
			<Provider store={ store }>
				<FullPostNavigation blogId="100" postId="2" />
			</Provider>
		);

		expect( WrappedComponent.mock.calls[ 0 ][ 0 ] ).toEqual(
			expect.objectContaining( { previousPostUrl: '#' } )
		);
	} );

	it( 'passes the comments API disabled state from Reader comment queries', () => {
		usePostCommentsApiDisabled.mockReturnValue( true );
		const WrappedComponent = vi.fn( () => <div data-testid="wrapped-full-post" /> );
		const FullPostNavigation = withFullPostNavigation( WrappedComponent );
		const store = createStore( ( state = {} ) => state, {
			readerUi: { currentStream: 'following' },
			ui: { language: { localeSlug: 'en' } },
		} );

		render(
			<Provider store={ store }>
				<FullPostNavigation blogId="100" postId="2" />
			</Provider>
		);

		expect( WrappedComponent ).toHaveBeenCalled();
		expect( WrappedComponent.mock.calls[ 0 ][ 0 ] ).toEqual(
			expect.objectContaining( {
				commentsApiDisabled: true,
			} )
		);
	} );
} );

describe( 'FullPostView Comments API Disabled Logic', () => {
	describe( 'when comments API is disabled', () => {
		it( 'should not render Comments component', () => {
			const store = createMockStore();
			const shouldShowComments = vi.fn( () => true );

			const { queryByTestId } = render(
				<Provider store={ store }>
					<MockFullPostView commentsApiDisabled shouldShowComments={ shouldShowComments } />
				</Provider>
			);

			expect( queryByTestId( 'comments' ) ).not.toBeInTheDocument();
		} );

		it( 'should not render CommentButton', () => {
			const store = createMockStore();
			const shouldShowComments = vi.fn( () => true );

			const { queryByTestId } = render(
				<Provider store={ store }>
					<MockFullPostView commentsApiDisabled shouldShowComments={ shouldShowComments } />
				</Provider>
			);

			expect( queryByTestId( 'comment-button' ) ).not.toBeInTheDocument();
		} );
	} );

	describe( 'when comments API is enabled', () => {
		it( 'should render Comments component when shouldShowComments is true', () => {
			const store = createMockStore();
			const shouldShowComments = vi.fn( () => true );

			const { queryByTestId } = render(
				<Provider store={ store }>
					<MockFullPostView
						commentsApiDisabled={ false }
						shouldShowComments={ shouldShowComments }
					/>
				</Provider>
			);

			expect( queryByTestId( 'comments' ) ).toBeInTheDocument();
		} );

		it( 'should render CommentButton when API is enabled', () => {
			const store = createMockStore();
			const shouldShowComments = vi.fn( () => true );

			const { queryByTestId } = render(
				<Provider store={ store }>
					<MockFullPostView
						commentsApiDisabled={ false }
						shouldShowComments={ shouldShowComments }
					/>
				</Provider>
			);

			expect( queryByTestId( 'comment-button' ) ).toBeInTheDocument();
		} );
	} );
} );

describe( 'FullPostView mark as read button', () => {
	it.each( [
		[ false, 'Mark post as read' ],
		[ true, 'Mark post as unread' ],
	] )( 'shows its label in a tooltip when is_seen is %s', ( isSeen, label ) => {
		const instance = new FullPostView( { post: { is_seen: isSeen } } );

		render( instance.renderMarkAsSeenButton() );

		expect( screen.getByRole( 'button', { name: label } ) ).toHaveAttribute(
			'data-tooltip',
			label
		);
	} );
} );

describe( 'FullPostView automatic mark-as-seen on view', () => {
	const baseProps = {
		canMarkSeen: true,
		teams: [],
		referralStream: '',
	};

	const feedPost = {
		is_seen: false,
		feed_ID: 1,
		feed_URL: 'https://example.com/feed',
		feed_item_ID: 10,
		global_ID: 'global-1',
	};

	// Drive the automatic path directly: skip the pageview branch (needs a site)
	// by pretending it already ran, and force the not-yet-loaded state.
	const runAttemptToSendPageView = ( instance ) => {
		instance.hasSentPageView = true;
		instance.hasLoaded = false;
		instance.attemptToSendPageView();
	};

	it( 'marks an unseen post as seen when the full post is viewed', () => {
		const requestMarkAsSeen = vi.fn();
		const instance = new FullPostView( {
			...baseProps,
			requestMarkAsSeen,
			requestMarkAsSeenBlog: vi.fn(),
			post: { ...feedPost, is_seen: false },
		} );

		runAttemptToSendPageView( instance );

		expect( requestMarkAsSeen ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'does not hit the seen endpoint when the post is already seen', () => {
		const requestMarkAsSeen = vi.fn();
		const requestMarkAsSeenBlog = vi.fn();
		const instance = new FullPostView( {
			...baseProps,
			requestMarkAsSeen,
			requestMarkAsSeenBlog,
			post: { ...feedPost, is_seen: true },
		} );

		runAttemptToSendPageView( instance );

		expect( requestMarkAsSeen ).not.toHaveBeenCalled();
		expect( requestMarkAsSeenBlog ).not.toHaveBeenCalled();
	} );

	it( 'does not hit the seen endpoint when seen is disabled for the feed', () => {
		const requestMarkAsSeen = vi.fn();
		const requestMarkAsSeenBlog = vi.fn();
		const instance = new FullPostView( {
			...baseProps,
			canMarkSeen: false,
			requestMarkAsSeen,
			requestMarkAsSeenBlog,
			post: { ...feedPost, is_seen: false },
		} );

		runAttemptToSendPageView( instance );

		expect( requestMarkAsSeen ).not.toHaveBeenCalled();
		expect( requestMarkAsSeenBlog ).not.toHaveBeenCalled();
	} );

	it( 'marks the post once seen eligibility resolves after the post already loaded', () => {
		const requestMarkAsSeen = vi.fn();
		const pendingProps = {
			...baseProps,
			canMarkSeen: false,
			requestMarkAsSeen,
			requestMarkAsSeenBlog: vi.fn(),
			post: { ...feedPost, is_seen: false },
		};
		const instance = new FullPostView( pendingProps );

		runAttemptToSendPageView( instance );
		expect( requestMarkAsSeen ).not.toHaveBeenCalled();

		instance.props = { ...pendingProps, canMarkSeen: true };
		instance.componentDidUpdate( pendingProps );

		expect( requestMarkAsSeen ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'marks a different post that happens to share the same post ID', () => {
		const requestMarkAsSeen = vi.fn();
		const first = {
			...baseProps,
			canMarkSeen: true,
			requestMarkAsSeen,
			requestMarkAsSeenBlog: vi.fn(),
			post: { ...feedPost, is_seen: false, ID: 42, feed_item_ID: 10, global_ID: 'post-a' },
			feed: { ID: 1 },
		};
		const instance = new FullPostView( first );

		runAttemptToSendPageView( instance );
		expect( requestMarkAsSeen ).toHaveBeenCalledTimes( 1 );

		// Reuses ID 42: post IDs are only unique per site.
		instance.props = {
			...first,
			post: { ...feedPost, is_seen: false, ID: 42, feed_item_ID: 20, global_ID: 'post-b' },
			feed: { ID: 2 },
		};
		instance.componentDidUpdate( first );

		expect( requestMarkAsSeen ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'marks a second post when neither post carries a global_ID', () => {
		const requestMarkAsSeen = vi.fn();
		// Cached posts can reach us without a `global_ID`.
		const first = {
			...baseProps,
			requestMarkAsSeen,
			requestMarkAsSeenBlog: vi.fn(),
			post: { ...feedPost, is_seen: false, feed_item_ID: 10, global_ID: undefined },
			feed: { ID: 1 },
		};
		const instance = new FullPostView( first );

		runAttemptToSendPageView( instance );
		expect( requestMarkAsSeen ).toHaveBeenCalledTimes( 1 );

		instance.props = {
			...first,
			post: { ...feedPost, is_seen: false, feed_item_ID: 20, global_ID: undefined },
			feed: { ID: 2 },
		};
		instance.componentDidUpdate( first );

		expect( requestMarkAsSeen ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'does not re-mark a post the reader explicitly marked as unseen', () => {
		const requestMarkAsSeen = vi.fn();
		const enabledProps = {
			...baseProps,
			canMarkSeen: true,
			requestMarkAsSeen,
			requestMarkAsSeenBlog: vi.fn(),
			post: { ...feedPost, is_seen: false },
		};
		const instance = new FullPostView( enabledProps );

		runAttemptToSendPageView( instance );
		expect( requestMarkAsSeen ).toHaveBeenCalledTimes( 1 );

		// Flipping the gate off and on is what drives the retry path.
		const regatingProps = { ...enabledProps, canMarkSeen: false };
		instance.props = regatingProps;
		instance.componentDidUpdate( enabledProps );

		instance.props = { ...enabledProps, canMarkSeen: true };
		instance.componentDidUpdate( regatingProps );

		expect( requestMarkAsSeen ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'does not re-mark while feed metadata hydrates for the same post', () => {
		const requestMarkAsSeen = vi.fn();
		const initialProps = {
			...baseProps,
			canMarkSeen: true,
			requestMarkAsSeen,
			requestMarkAsSeenBlog: vi.fn(),
			post: { ...feedPost, is_seen: false, ID: 42 },
			feed: { ID: 1 },
		};
		const instance = new FullPostView( initialProps );

		runAttemptToSendPageView( instance );
		expect( requestMarkAsSeen ).toHaveBeenCalledTimes( 1 );

		instance.props = { ...initialProps, feed: { ID: 2 } };
		instance.componentDidUpdate( initialProps );

		expect( requestMarkAsSeen ).toHaveBeenCalledTimes( 1 );
	} );
} );

describe( 'FullPostView subscribe notice', () => {
	const createInstance = () => {
		const successNotice = vi.fn();
		const instance = new FullPostView( {
			post: { ID: 1, site_ID: 100, site_name: 'Example Blog' },
			successNotice,
		} );
		instance.setState = vi.fn();
		return { instance, successNotice };
	};

	it( 'confirms a completed subscription', () => {
		const { instance, successNotice } = createInstance();

		instance.showFollowSuccessNotice( true, 'Example Blog' );

		expect( successNotice ).toHaveBeenCalledWith(
			'Success! You are now subscribed to "Example Blog".',
			{ duration: 3000 }
		);
	} );

	it( 'confirms a completed unsubscription', () => {
		const { instance, successNotice } = createInstance();

		instance.showFollowSuccessNotice( false, 'Example Blog' );

		expect( successNotice ).toHaveBeenCalledWith(
			'Success! You are now unsubscribed from "Example Blog".',
			{ duration: 3000 }
		);
	} );

	it( 'skips the notice when there is no site name to show', () => {
		const { instance, successNotice } = createInstance();

		instance.showFollowSuccessNotice( true, null );

		expect( successNotice ).not.toHaveBeenCalled();
	} );

	it( 'opens the suggested follows dialog on click without confirming yet', () => {
		const { instance, successNotice } = createInstance();

		instance.openSuggestedFollowsModal( true );

		expect( instance.setState ).toHaveBeenCalledWith( { isSuggestedFollowsModalOpen: true } );
		expect( successNotice ).not.toHaveBeenCalled();
	} );
} );
