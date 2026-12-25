/**
 * @vitest-environment jsdom
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { Provider } from 'react-redux';
import { createStore } from 'redux';
import { vi } from 'vitest';
import PostComments from '..';

vi.mock( '../form-root', () => ( { default: () => <textarea aria-label="Add a comment" /> } ) );

vi.mock( '../post-comment', () => ( {
	default: ( props ) => <li data-testid="post-comment">{ props.commentId }</li>,
} ) );

const BASE = 'https://public-api.wordpress.com';

const loadingPlaceholder = <p>Loading comments</p>;

const post = {
	ID: 456,
	site_ID: 123,
	discussion: {
		comment_count: 2,
		comments_open: true,
	},
};

const renderComments = ( props = {} ) => {
	const queryClient = new QueryClient( { defaultOptions: { queries: { retry: false } } } );
	const store = createStore(
		(
			state = {
				currentUser: {
					id: 1,
					capabilities: { 123: {} },
				},
			}
		) => state
	);

	const renderElement = ( nextProps = props ) => (
		<QueryClientProvider client={ queryClient }>
			<Provider store={ store }>
				<PostComments post={ post } commentCount={ 2 } { ...nextProps } />
			</Provider>
		</QueryClientProvider>
	);

	const result = render( renderElement() );

	return {
		...result,
		queryClient,
		rerenderComments: ( nextProps ) => result.rerender( renderElement( nextProps ) ),
	};
};

describe( 'PostComments', () => {
	beforeAll( () => {
		nock.disableNetConnect();
	} );

	beforeEach( () => {
		nock.cleanAll();
	} );

	it( 'shows the loading placeholder until the first comments page resolves', async () => {
		let releaseResponse;
		const responseReady = new Promise( ( resolve ) => {
			releaseResponse = resolve;
		} );
		nock( BASE )
			.get( '/rest/v1.1/sites/123/posts/456/replies' )
			.query( {
				number: '50',
				status: 'approved',
				order: 'DESC',
				author_wpcom_data: 'true',
				force: 'wpcom',
			} )
			.reply( 200, async () => {
				await responseReady;
				return {
					comments: [
						{
							ID: 2,
							content: 'Second',
							date: '2026-05-02T00:00:00.000Z',
							parent: false,
							author: { ID: 10, name: 'Second Author' },
							status: 'approved',
						},
						{
							ID: 1,
							content: 'First',
							date: '2026-05-01T00:00:00.000Z',
							parent: false,
							author: { ID: 10, name: 'First Author' },
							status: 'approved',
						},
					],
					found: 2,
				};
			} );

		renderComments( { loadingPlaceholder } );

		try {
			expect( screen.getByText( 'Loading comments' ) ).toBeVisible();
			expect( screen.queryByText( 'No comments' ) ).not.toBeInTheDocument();
			expect( screen.queryAllByTestId( 'post-comment' ) ).toHaveLength( 0 );
			expect( screen.queryByRole( 'textbox', { name: 'Add a comment' } ) ).not.toBeInTheDocument();

			releaseResponse();

			const comments = await screen.findAllByTestId( 'post-comment' );
			expect( comments.map( ( comment ) => comment.textContent ) ).toEqual( [ '2', '1' ] );
			comments.forEach( ( comment ) => expect( comment ).toBeVisible() );
			expect( screen.queryByText( 'Loading comments' ) ).not.toBeInTheDocument();
			expect( screen.getByText( '2 comments' ) ).toBeVisible();
			expect( screen.getByRole( 'textbox', { name: 'Add a comment' } ) ).toBeVisible();
		} finally {
			releaseResponse();
		}
	} );

	it( 'keeps the comments list mounted while a failed first page refetches', async () => {
		let releaseRetry;
		const retryResponse = new Promise( ( resolve ) => {
			releaseRetry = resolve;
		} );
		const onRequest = vi.fn();
		nock( BASE )
			.get( '/rest/v1.1/sites/123/posts/456/replies' )
			.query( true )
			.reply( 500, { error: 'server_error', message: 'Failed to load comments' } )
			.get( '/rest/v1.1/sites/123/posts/456/replies' )
			.query( true )
			.reply( 500, async () => {
				await retryResponse;
				return { error: 'server_error', message: 'Failed to load comments' };
			} )
			.on( 'request', onRequest );

		const { queryClient } = renderComments( { loadingPlaceholder } );

		try {
			await waitFor( () => expect( screen.getByText( 'No comments' ) ).toBeVisible() );
			const editor = screen.getByRole( 'textbox', { name: 'Add a comment' } );

			act( () => {
				queryClient.refetchQueries();
			} );
			await waitFor( () => expect( onRequest ).toHaveBeenCalledTimes( 2 ) );

			expect( screen.queryByText( 'Loading comments' ) ).not.toBeInTheDocument();
			expect( screen.getByRole( 'textbox', { name: 'Add a comment' } ) ).toBe( editor );
		} finally {
			releaseRetry();
		}
	} );

	it( 'renders comments from React Query without requiring Redux comment state', async () => {
		nock( BASE )
			.get( '/rest/v1.1/sites/123/posts/456/replies' )
			.query( {
				number: '50',
				status: 'approved',
				order: 'DESC',
				author_wpcom_data: 'true',
				force: 'wpcom',
			} )
			.reply( 200, {
				comments: [
					{
						ID: 2,
						content: 'Second',
						date: '2026-05-02T00:00:00.000Z',
						parent: false,
						author: { ID: 10, name: 'Second Author' },
						status: 'approved',
					},
					{
						ID: 1,
						content: 'First',
						date: '2026-05-01T00:00:00.000Z',
						parent: false,
						author: { ID: 10, name: 'First Author' },
						status: 'approved',
					},
				],
				found: 2,
			} );

		renderComments();

		await waitFor( () => {
			expect( screen.getAllByTestId( 'post-comment' ).map( ( item ) => item.textContent ) ).toEqual(
				[ '2', '1' ]
			);
		} );
	} );

	it( 'fetches and renders a starting comment that is outside the initial comments page', async () => {
		nock( BASE )
			.get( '/rest/v1.1/sites/123/posts/456/replies' )
			.query( {
				number: '50',
				status: 'approved',
				order: 'DESC',
				author_wpcom_data: 'true',
				force: 'wpcom',
			} )
			.reply( 200, {
				comments: [
					{
						ID: 2,
						content: 'Second',
						date: '2026-05-02T00:00:00.000Z',
						parent: false,
						author: { ID: 10, name: 'Second Author' },
						status: 'approved',
					},
					{
						ID: 1,
						content: 'First',
						date: '2026-05-01T00:00:00.000Z',
						parent: false,
						author: { ID: 10, name: 'First Author' },
						status: 'approved',
					},
				],
				found: 2,
			} );
		nock( BASE )
			.get( '/rest/v1.1/sites/123/comments/789' )
			.query( {
				author_wpcom_data: 'true',
				force: 'wpcom',
			} )
			.reply( 200, {
				ID: 789,
				content: 'Deep linked',
				date: '2026-05-03T00:00:00.000Z',
				parent: false,
				post: { ID: 456 },
				author: { ID: 10, name: 'Deep Author' },
				status: 'approved',
			} );

		renderComments( { startingCommentId: 789 } );

		await waitFor( () => {
			expect( screen.getAllByTestId( 'post-comment' ).map( ( item ) => item.textContent ) ).toEqual(
				expect.arrayContaining( [ '789' ] )
			);
		} );
	} );

	it( 'does not paginate while waiting for a starting comment outside the initial comments page', async () => {
		const initialComments = Array.from( { length: 50 }, ( _, index ) => ( {
			ID: index + 1,
			content: `Comment ${ index + 1 }`,
			date: new Date( Date.UTC( 2026, 4, index + 1 ) ).toISOString(),
			parent: false,
			author: { ID: 10, name: `Author ${ index + 1 }` },
			status: 'approved',
		} ) );
		const earlierCommentsRequest = nock( BASE )
			.get( '/rest/v1.1/sites/123/posts/456/replies' )
			.query( {
				number: '50',
				status: 'approved',
				order: 'DESC',
				author_wpcom_data: 'true',
				force: 'wpcom',
				before: '2026-05-01T00:00:00.000Z',
			} )
			.reply( 200, {
				comments: [
					{
						ID: 51,
						content: 'Earlier',
						date: '2026-04-30T00:00:00.000Z',
						parent: false,
						author: { ID: 10, name: 'Earlier Author' },
						status: 'approved',
					},
				],
				found: 51,
			} );

		nock( BASE )
			.get( '/rest/v1.1/sites/123/posts/456/replies' )
			.query( {
				number: '50',
				status: 'approved',
				order: 'DESC',
				author_wpcom_data: 'true',
				force: 'wpcom',
			} )
			.reply( 200, {
				comments: initialComments,
				found: 51,
			} );
		nock( BASE )
			.get( '/rest/v1.1/sites/123/comments/789' )
			.query( {
				author_wpcom_data: 'true',
				force: 'wpcom',
			} )
			.delay( 100 )
			.reply( 200, {
				ID: 789,
				content: 'Deep linked',
				date: '2026-05-03T00:00:00.000Z',
				parent: false,
				post: { ID: 456 },
				author: { ID: 10, name: 'Deep Author' },
				status: 'approved',
			} );

		renderComments( { startingCommentId: 789 } );

		await waitFor( () => {
			expect( screen.getAllByTestId( 'post-comment' ) ).toHaveLength( 50 );
		} );

		expect( earlierCommentsRequest.isDone() ).toBe( false );
	} );

	it( 'renders a starting reply when its parent is not in the loaded comments page', async () => {
		nock( BASE )
			.get( '/rest/v1.1/sites/123/posts/456/replies' )
			.query( {
				number: '50',
				status: 'approved',
				order: 'DESC',
				author_wpcom_data: 'true',
				force: 'wpcom',
			} )
			.reply( 200, {
				comments: [
					{
						ID: 2,
						content: 'Second',
						date: '2026-05-02T00:00:00.000Z',
						parent: false,
						author: { ID: 10, name: 'Second Author' },
						status: 'approved',
					},
					{
						ID: 1,
						content: 'First',
						date: '2026-05-01T00:00:00.000Z',
						parent: false,
						author: { ID: 10, name: 'First Author' },
						status: 'approved',
					},
				],
				found: 2,
			} );
		nock( BASE )
			.get( '/rest/v1.1/sites/123/comments/789' )
			.query( {
				author_wpcom_data: 'true',
				force: 'wpcom',
			} )
			.reply( 200, {
				ID: 789,
				content: 'Deep linked reply',
				date: '2026-05-03T00:00:00.000Z',
				parent: { ID: 999 },
				post: { ID: 456 },
				author: { ID: 10, name: 'Deep Author' },
				status: 'approved',
			} );

		renderComments( { startingCommentId: 789 } );

		await waitFor( () => {
			expect( screen.getAllByTestId( 'post-comment' ).map( ( item ) => item.textContent ) ).toEqual(
				expect.arrayContaining( [ '789' ] )
			);
		} );
	} );

	it( 'does not fetch the starting comment separately when it is already in the comments page', async () => {
		const startingCommentRequest = nock( BASE )
			.get( '/rest/v1.1/sites/123/comments/2' )
			.query( {
				author_wpcom_data: 'true',
				force: 'wpcom',
			} )
			.reply( 200, {
				ID: 2,
				content: 'Second',
				date: '2026-05-02T00:00:00.000Z',
				parent: false,
				post: { ID: 456 },
				author: { ID: 10, name: 'Second Author' },
				status: 'approved',
			} );

		nock( BASE )
			.get( '/rest/v1.1/sites/123/posts/456/replies' )
			.query( {
				number: '50',
				status: 'approved',
				order: 'DESC',
				author_wpcom_data: 'true',
				force: 'wpcom',
			} )
			.reply( 200, {
				comments: [
					{
						ID: 2,
						content: 'Second',
						date: '2026-05-02T00:00:00.000Z',
						parent: false,
						author: { ID: 10, name: 'Second Author' },
						status: 'approved',
					},
					{
						ID: 1,
						content: 'First',
						date: '2026-05-01T00:00:00.000Z',
						parent: false,
						author: { ID: 10, name: 'First Author' },
						status: 'approved',
					},
				],
				found: 2,
			} );

		renderComments( { startingCommentId: 2 } );

		await waitFor( () => {
			expect( screen.getAllByTestId( 'post-comment' ).map( ( item ) => item.textContent ) ).toEqual(
				[ '2', '1' ]
			);
		} );

		expect( startingCommentRequest.isDone() ).toBe( false );
	} );

	const comment = ( ID, date ) => ( {
		ID,
		content: `Comment ${ ID }`,
		date,
		parent: false,
		author: { ID: 10, name: 'Author' },
		status: 'approved',
	} );

	const replyWithNewestPage = () =>
		nock( BASE )
			.get( '/rest/v1.1/sites/123/posts/456/replies' )
			.query( ( query ) => query.order === 'DESC' )
			.reply( 200, {
				comments: [
					comment( 2, '2026-05-02T00:00:00.000Z' ),
					comment( 1, '2026-05-01T00:00:00.000Z' ),
				],
				found: 3,
			} );

	const replyWithLaterPage = () =>
		nock( BASE )
			.get( '/rest/v1.1/sites/123/posts/456/replies' )
			.query( ( query ) => query.order === 'ASC' )
			.reply( 200, { comments: [ comment( 3, '2026-05-03T00:00:00.000Z' ) ], found: 3 } );

	it( 'does not request later comments when a thread opens at its newest comment', async () => {
		replyWithNewestPage();
		const laterRequest = replyWithLaterPage();

		renderComments( { startingCommentId: 2 } );

		await waitFor( () => expect( screen.getAllByTestId( 'post-comment' ) ).toHaveLength( 2 ) );
		await new Promise( ( resolve ) => setTimeout( resolve, 50 ) );
		expect( laterRequest.isDone() ).toBe( false );
	} );

	it( 'requests later comments when the latest one the caller knows of is missing', async () => {
		replyWithNewestPage();
		const laterRequest = replyWithLaterPage();

		nock( BASE )
			.get( '/rest/v1.1/sites/123/posts/456/replies' )
			.query( ( query ) => query.order === 'DESC' )
			.reply( 200, {
				comments: [
					comment( 3, '2026-05-03T00:00:00.000Z' ),
					comment( 2, '2026-05-02T00:00:00.000Z' ),
					comment( 1, '2026-05-01T00:00:00.000Z' ),
				],
				found: 3,
			} );

		renderComments( { startingCommentId: 2, latestCommentId: 3 } );

		await waitFor( () => expect( laterRequest.isDone() ).toBe( true ) );
		await waitFor( () =>
			expect(
				screen.getAllByTestId( 'post-comment' ).map( ( item ) => item.textContent )
			).toContain( '3' )
		);
	} );

	it( 'requests later comments after loading earlier ones when the latest one is missing', async () => {
		const comments = ( from, to ) =>
			Array.from( { length: to - from + 1 }, ( _, i ) =>
				comment( to - i, new Date( Date.UTC( 2026, 0, 1, to - i ) ).toISOString() )
			);
		const newest = ( query ) => query.order === 'DESC' && ! query.before;
		nock( BASE )
			.get( '/rest/v1.1/sites/123/posts/456/replies' )
			.query( newest )
			.reply( 200, { comments: comments( 3, 52 ), found: 60 } );
		nock( BASE )
			.get( '/rest/v1.1/sites/123/posts/456/replies' )
			.query( ( query ) => !! query.before )
			.times( 2 )
			.reply( 200, { comments: comments( 1, 3 ), found: 60 } );
		nock( BASE )
			.get( '/rest/v1.1/sites/123/posts/456/replies' )
			.query( ( query ) => query.order === 'ASC' )
			.reply( 200, { comments: comments( 53, 53 ), found: 2 } );
		nock( BASE )
			.get( '/rest/v1.1/sites/123/posts/456/replies' )
			.query( newest )
			.reply( 200, { comments: comments( 4, 53 ), found: 61 } );

		renderComments( { commentCount: 60, startingCommentId: 10, latestCommentId: 53 } );

		await waitFor( () =>
			expect(
				screen.getAllByTestId( 'post-comment' ).map( ( item ) => item.textContent )
			).toContain( '53' )
		);
	} );

	it( 'requests later comments once when the latest one never loads', async () => {
		replyWithNewestPage();
		const laterRequests = nock( BASE )
			.get( '/rest/v1.1/sites/123/posts/456/replies' )
			.query( ( query ) => query.order === 'ASC' )
			.times( 3 )
			.reply( 200, { comments: [], found: 2 } );

		renderComments( { startingCommentId: 2, latestCommentId: 3 } );

		await waitFor( () => expect( laterRequests.pendingMocks() ).toHaveLength( 1 ) );
		await new Promise( ( resolve ) => setTimeout( resolve, 100 ) );
		expect( laterRequests.pendingMocks() ).toHaveLength( 1 );
	} );

	it( 'resets inline expansion when the post changes', async () => {
		const nextPost = {
			...post,
			ID: 457,
		};
		nock( BASE )
			.get( '/rest/v1.1/sites/123/posts/456/replies' )
			.query( {
				number: '50',
				status: 'approved',
				order: 'DESC',
				author_wpcom_data: 'true',
				force: 'wpcom',
			} )
			.reply( 200, {
				comments: [
					{
						ID: 2,
						content: 'Second',
						date: '2026-05-02T00:00:00.000Z',
						parent: false,
						author: { ID: 10, name: 'Second Author' },
						status: 'approved',
					},
					{
						ID: 1,
						content: 'First',
						date: '2026-05-01T00:00:00.000Z',
						parent: false,
						author: { ID: 10, name: 'First Author' },
						status: 'approved',
					},
				],
				found: 2,
			} );
		nock( BASE )
			.get( '/rest/v1.1/sites/123/posts/457/replies' )
			.query( {
				number: '50',
				status: 'approved',
				order: 'DESC',
				author_wpcom_data: 'true',
				force: 'wpcom',
			} )
			.reply( 200, {
				comments: [
					{
						ID: 11,
						content: 'Next second',
						date: '2026-05-02T00:00:00.000Z',
						parent: false,
						author: { ID: 10, name: 'Next Second Author' },
						status: 'approved',
					},
					{
						ID: 10,
						content: 'Next first',
						date: '2026-05-01T00:00:00.000Z',
						parent: false,
						author: { ID: 10, name: 'Next First Author' },
						status: 'approved',
					},
				],
				found: 2,
			} );

		const { rerenderComments } = renderComments( {
			expandableView: true,
			showCommentCount: false,
		} );

		await waitFor( () => {
			expect( screen.getAllByTestId( 'post-comment' ).map( ( item ) => item.textContent ) ).toEqual(
				[ '2' ]
			);
		} );

		await userEvent.click( screen.getByRole( 'button', { name: 'Show more comments' } ) );

		await waitFor( () => {
			expect( screen.getAllByTestId( 'post-comment' ).map( ( item ) => item.textContent ) ).toEqual(
				[ '2', '1' ]
			);
		} );

		rerenderComments( {
			post: nextPost,
			expandableView: true,
			showCommentCount: false,
		} );

		await waitFor( () => {
			expect( screen.getAllByTestId( 'post-comment' ).map( ( item ) => item.textContent ) ).toEqual(
				[ '11' ]
			);
		} );
	} );

	it( 'does not render comments while the post identity is missing', async () => {
		const consoleErrorSpy = vi.spyOn( console, 'error' ).mockImplementation( () => {} );

		nock( BASE )
			.get( '/rest/v1.1/sites/123/posts/456/replies' )
			.query( {
				number: '50',
				status: 'approved',
				order: 'DESC',
				author_wpcom_data: 'true',
				force: 'wpcom',
			} )
			.reply( 200, {
				comments: [
					{
						ID: 2,
						content: 'Second',
						date: '2026-05-02T00:00:00.000Z',
						parent: false,
						author: { ID: 10, name: 'Second Author' },
						status: 'approved',
					},
					{
						ID: 1,
						content: 'First',
						date: '2026-05-01T00:00:00.000Z',
						parent: false,
						author: { ID: 10, name: 'First Author' },
						status: 'approved',
					},
				],
				found: 2,
			} );

		const { rerenderComments } = renderComments( {
			expandableView: true,
			showCommentCount: false,
		} );

		await waitFor( () => {
			expect( screen.getAllByTestId( 'post-comment' ).map( ( item ) => item.textContent ) ).toEqual(
				[ '2' ]
			);
		} );

		await userEvent.click( screen.getByRole( 'button', { name: 'Show more comments' } ) );

		await waitFor( () => {
			expect( screen.getAllByTestId( 'post-comment' ).map( ( item ) => item.textContent ) ).toEqual(
				[ '2', '1' ]
			);
		} );

		rerenderComments( {
			post: {
				discussion: post.discussion,
			},
			expandableView: true,
			showCommentCount: false,
		} );

		expect( screen.queryAllByTestId( 'post-comment' ) ).toEqual( [] );
		expect( consoleErrorSpy ).not.toHaveBeenCalled();
		consoleErrorSpy.mockRestore();
	} );
} );
