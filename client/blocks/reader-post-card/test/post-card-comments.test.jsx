/**
 * @vitest-environment jsdom
 */
import { siteCommentsInfiniteQuery } from '@automattic/api-queries';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { Provider } from 'react-redux';
import { applyMiddleware, createStore } from 'redux';
import { thunk as thunkMiddleware } from 'redux-thunk';
import { vi } from 'vitest';
import { mockAllIsIntersecting } from 'calypso/test-helpers/intersection-observer';
import PostCardComments from '../post-card-comments';

const post = {
	ID: 1,
	site_ID: 100,
	URL: 'https://example.com/post',
	discussion: {
		comment_count: 3,
		comments_open: true,
	},
};

const renderPostCardComments = ( props = {}, comments ) => {
	const queryClient = new QueryClient( { defaultOptions: { queries: { retry: false } } } );
	if ( comments ) {
		const query = siteCommentsInfiniteQuery( { siteId: post.site_ID, postId: post.ID, number: 5 } );
		queryClient.setQueryData( query.queryKey, {
			pages: [ { comments, found: comments.length } ],
			pageParams: [ undefined ],
		} );
	}
	const store = createStore(
		(
			currentState = {
				currentUser: {
					id: 1,
					user: { avatar_URL: 'https://example.com/avatar.jpg', username: 'reader' },
					capabilities: { 100: {} },
				},
				comments: {
					items: { '100-1': [] },
					fetchStatus: {},
					errors: {},
					activeReplies: {},
					inlineExpansion: {},
				},
				userSuggestions: { items: {} },
				route: { path: { current: '/read', previous: '/read' } },
			}
		) => currentState,
		applyMiddleware( thunkMiddleware )
	);

	return render(
		<QueryClientProvider client={ queryClient }>
			<Provider store={ store }>
				<PostCardComments post={ post } { ...props } />
			</Provider>
		</QueryClientProvider>
	);
};

describe( 'PostCardComments', () => {
	it( 'renders the comments UI before comments have been fetched into Redux', () => {
		renderPostCardComments();

		expect( screen.getByPlaceholderText( 'Add a comment…' ) ).toBeVisible();
	} );

	it( 'renders the closed message when comments are closed but existing comments are counted', () => {
		renderPostCardComments( {
			post: {
				...post,
				discussion: {
					comment_count: 3,
					comments_open: false,
				},
			},
		} );

		expect( screen.getByText( 'Comments closed.' ) ).toBeVisible();
	} );

	it( 'does not render comments when comments are closed and there are no comments', () => {
		const { container } = renderPostCardComments( {
			post: {
				...post,
				discussion: {
					comment_count: 0,
					comments_open: false,
				},
			},
		} );

		expect( container ).toBeEmptyDOMElement();
	} );
} );

describe( 'Recent feed comment preview', () => {
	const comment = {
		ID: 20,
		status: 'approved',
		type: 'comment',
		parent: false,
		author: { ID: 2, name: 'Alex' },
		content: '<p>Love <em>this</em> &amp; that!</p>',
		date: '2026-12-02T00:00:00Z',
	};

	it( 'leaves no field or space on posts with no comments even when open', () => {
		const { container } = renderPostCardComments( {
			preview: true,
			post: { ...post, discussion: { comments_open: true, comment_count: 0 } },
		} );
		expect( container ).toBeEmptyDOMElement();
	} );

	it( 'leaves out the preview when only pingbacks and trackbacks are available', () => {
		renderPostCardComments( { preview: true }, [
			{ ...comment, type: 'pingback' },
			{ ...comment, ID: 21, type: 'trackback' },
		] );
		mockAllIsIntersecting( true );
		expect( screen.queryByRole( 'list' ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'textbox' ) ).not.toBeInTheDocument();
	} );

	it( 'previews the latest orphan reply when the five newest comments are replies', async () => {
		renderPostCardComments(
			{ preview: true },
			Array.from( { length: 5 }, ( _, index ) => ( {
				...comment,
				ID: 30 + index,
				parent: { ID: 12 },
				content: `Reply ${ index }`,
				date: `2026-12-0${ index + 1 }T00:00:00Z`,
			} ) )
		);
		mockAllIsIntersecting( true );
		expect( await screen.findByTitle( 'View discussion' ) ).toHaveTextContent( 'Reply 4' );
	} );

	it( 'keeps a submitted reply visible without offering an unsupported nested reply', async () => {
		const user = userEvent.setup();
		renderPostCardComments( { preview: true }, [ comment ] );
		mockAllIsIntersecting( true );
		await user.click( await screen.findByRole( 'button', { name: 'Reply' } ) );
		const request = nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/sites/100/comments/20/replies/new' )
			.reply( 200, {
				...comment,
				ID: 25,
				parent: { ID: 20 },
				author: { ID: 1, name: 'Reader' },
				content: 'My reply',
			} );
		await user.type( screen.getByPlaceholderText( 'Add a comment…' ), 'My reply' );
		await user.click( screen.getByRole( 'button', { name: 'Send' } ) );
		expect( await screen.findByText( 'My reply' ) ).toBeVisible();
		expect( request.isDone() ).toBe( true );
		expect( screen.getAllByRole( 'button', { name: 'Reply' } ) ).toHaveLength( 1 );
		expect( screen.getByTitle( 'View discussion' ) ).toBeVisible();
	} );

	it( 'opens the discussion from just the latest approved top-level text comment', async () => {
		const user = userEvent.setup();
		const handleClick = vi.fn();
		renderPostCardComments( { preview: true, handleClick }, [
			{ ...comment, ID: 19, content: 'Earlier' },
			comment,
			{
				...comment,
				ID: 21,
				author: { ID: 1, name: 'Reader' },
				parent: { ID: 20 },
				content: 'My earlier reply',
			},
			{ ...comment, ID: 22, type: 'pingback', content: 'Pingback' },
			{ ...comment, ID: 23, content: '<p><img src="test.jpg" /></p>' },
			{ ...comment, ID: 24, status: 'unapproved', author: { ID: 1 }, content: 'Pending' },
		] );
		expect( screen.queryByRole( 'button', { name: 'Reply' } ) ).not.toBeInTheDocument();
		mockAllIsIntersecting( true );
		const preview = await screen.findByTitle( 'View discussion' );
		expect( preview ).toHaveTextContent( 'Alex Love this & that!' );
		expect(
			screen.queryByText( /Earlier|My earlier reply|Pingback|Pending/ )
		).not.toBeInTheDocument();
		expect( screen.queryByRole( 'textbox' ) ).not.toBeInTheDocument();
		await user.click( preview );
		expect( handleClick ).toHaveBeenCalledExactlyOnceWith( { post, comments: true } );
	} );

	it( 'opens and closes the reply field on demand without opening the post', async () => {
		const user = userEvent.setup();
		const handleClick = vi.fn();
		renderPostCardComments( { preview: true, handleClick }, [ comment ] );
		mockAllIsIntersecting( true );
		await user.click( await screen.findByRole( 'button', { name: 'Reply' } ) );
		const field = screen.getByPlaceholderText( 'Add a comment…' );
		expect( field ).toBeVisible();
		await user.type( field, 'Draft reply' );
		await user.click( screen.getByRole( 'button', { name: 'Cancel' } ) );
		expect( screen.queryByRole( 'textbox' ) ).not.toBeInTheDocument();
		await user.click( screen.getByRole( 'button', { name: 'Reply' } ) );
		expect( screen.getByPlaceholderText( 'Add a comment…' ) ).toHaveValue( '' );
		expect( handleClick ).not.toHaveBeenCalled();
	} );

	it( 'shows the comment without a reply action when the thread is closed', async () => {
		renderPostCardComments(
			{
				preview: true,
				post: { ...post, discussion: { comments_open: false, comment_count: 1 } },
			},
			[ comment ]
		);
		mockAllIsIntersecting( true );
		expect( await screen.findByTitle( 'View discussion' ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'Reply' } ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'textbox' ) ).not.toBeInTheDocument();
	} );
} );
