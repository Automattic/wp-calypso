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

let pollForNewComments;

vi.mock( 'calypso/lib/interval', async () => ( {
	...( await vi.importActual( 'calypso/lib/interval' ) ),
	Interval: ( { onTick } ) => {
		pollForNewComments = onTick;
		return null;
	},
} ) );

vi.mock( '../form-root', () => ( { default: () => null } ) );

vi.mock( '../post-comment', () => ( {
	default: ( props ) => (
		<li className="comments__comment" data-testid="post-comment">
			<strong id={ `comment-${ props.commentId }` }>{ props.commentId }</strong>
		</li>
	),
} ) );

const BASE = 'https://public-api.wordpress.com';

const post = {
	ID: 456,
	site_ID: 123,
	discussion: {
		comment_count: 2,
		comments_open: true,
	},
};

const makeComment = ( id, day ) => ( {
	ID: id,
	content: `Comment ${ id }`,
	date: `2026-05-0${ day }T00:00:00.000Z`,
	parent: false,
	author: { ID: 10, name: `Author ${ id }` },
	status: 'approved',
} );

const mockThread = ( comments, found = comments.length ) =>
	nock( BASE )
		.get( '/rest/v1.1/sites/123/posts/456/replies' )
		.query( ( query ) => query.order === 'DESC' && ! query.before )
		.reply( 200, { comments, found } );

const mockComments = () => mockThread( [ makeComment( 2, 2 ), makeComment( 1, 1 ) ] );

// The check asks for one comment after the newest loaded one; `found` counts that one too.
const mockNewComments = ( comments ) => {
	nock( BASE )
		.get( '/rest/v1.1/sites/123/posts/456/replies' )
		.query( ( query ) => query.order === 'ASC' && query.number === '1' )
		.reply( 200, { comments: comments.slice( 0, 1 ), found: 1 + comments.length } );
	mockThread( [ ...comments ].reverse().concat( [ makeComment( 2, 2 ), makeComment( 1, 1 ) ] ) );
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

	return render(
		<QueryClientProvider client={ queryClient }>
			<Provider store={ store }>
				<PostComments post={ post } commentCount={ 2 } shouldPollForNewComments { ...props } />
			</Provider>
		</QueryClientProvider>
	);
};

const getRenderedCommentIds = () =>
	screen.getAllByTestId( 'post-comment' ).map( ( item ) => item.textContent );

describe( 'PostComments polling for new comments', () => {
	beforeAll( () => {
		nock.disableNetConnect();
		Element.prototype.scrollIntoView = vi.fn();
	} );

	beforeEach( () => {
		nock.cleanAll();
	} );

	it( 'inserts new comments right away by default', async () => {
		mockComments();
		mockNewComments( [ makeComment( 3, 3 ) ] );

		renderComments();
		await waitFor( () => expect( getRenderedCommentIds() ).toEqual( [ '2', '1' ] ) );

		await act( () => pollForNewComments() );

		await waitFor( () => expect( getRenderedCommentIds() ).toEqual( [ '3', '2', '1' ] ) );
		expect( screen.queryByRole( 'button', { name: /new update/ } ) ).not.toBeInTheDocument();
	} );

	it( 'holds new comments behind a pill until it is clicked when deferring', async () => {
		const user = userEvent.setup();
		mockComments();
		mockNewComments( [ makeComment( 3, 3 ), makeComment( 4, 4 ) ] );

		renderComments( { deferNewComments: true } );
		await waitFor( () => expect( getRenderedCommentIds() ).toEqual( [ '2', '1' ] ) );

		await act( () => pollForNewComments() );

		const pill = await screen.findByRole( 'button', { name: '2 new updates' } );
		expect( getRenderedCommentIds() ).toEqual( [ '2', '1' ] );

		await user.click( pill );

		expect( getRenderedCommentIds() ).toEqual( [ '4', '3', '2', '1' ] );
		expect( pill ).not.toBeInTheDocument();
		expect( document.getElementById( 'comment-4' ).closest( 'li' ) ).toHaveFocus();
	} );

	it.each( [
		[ 'the starting comment is loaded', 1 ],
		[ 'the starting comment is missing', 99 ],
	] )( 'scrolls to the first highlighted comment when %s', async ( _, startingCommentId ) => {
		Element.prototype.scrollIntoView.mockClear();
		mockComments();

		renderComments( { startingCommentId, highlightedCommentIds: [ startingCommentId, 2 ] } );

		await waitFor( () =>
			expect(
				Element.prototype.scrollIntoView.mock.contexts.map( ( element ) => element.id )
			).toEqual( [ 'comment-2' ] )
		);
	} );

	// The check's reload joins the Load more request, so its result holds older comments
	// the thread hadn't loaded yet, which aren't new.
	it( 'does not hold back older comments that load during a check', async () => {
		const user = userEvent.setup();
		const day = ( n ) => new Date( Date.UTC( 2026, 0, 1, n ) ).toISOString();
		const comments = ( from, to ) =>
			Array.from( { length: to - from + 1 }, ( _, i ) => ( {
				...makeComment( to - i, 1 ),
				date: day( to - i ),
			} ) );
		nock( BASE )
			.get( '/rest/v1.1/sites/123/posts/456/replies' )
			.query( ( query ) => query.order === 'DESC' && ! query.before )
			.reply( 200, { comments: comments( 11, 60 ), found: 60 } );
		nock( BASE )
			.get( '/rest/v1.1/sites/123/posts/456/replies' )
			.query( ( query ) => !! query.before )
			.delay( 100 )
			.reply( 200, { comments: comments( 1, 10 ), found: 60 } );
		nock( BASE )
			.get( '/rest/v1.1/sites/123/posts/456/replies' )
			.query( ( query ) => !! query.after )
			.reply( 200, { comments: [ { ...makeComment( 61, 1 ), date: day( 61 ) } ], found: 2 } );

		renderComments( { deferNewComments: true, commentCount: 60, initialSize: 60 } );
		const loadMore = await screen.findByRole( 'button', { name: /Load more comments/ } );

		await user.click( loadMore );
		await act( () => pollForNewComments() );

		await waitFor( () => expect( screen.getAllByTestId( 'post-comment' ) ).toHaveLength( 60 ) );
		expect( screen.queryByRole( 'button', { name: /new update/ } ) ).not.toBeInTheDocument();
	} );

	it( 'shows the total a check finds while earlier comments are still to load', async () => {
		const day = ( n ) => new Date( Date.UTC( 2026, 0, 1, n ) ).toISOString();
		const comments = ( from, to ) =>
			Array.from( { length: to - from + 1 }, ( _, i ) => ( {
				...makeComment( to - i, 1 ),
				date: day( to - i ),
			} ) );
		mockThread( comments( 101, 150 ), 200 );
		nock( BASE )
			.get( '/rest/v1.1/sites/123/posts/456/replies' )
			.query( ( query ) => query.order === 'ASC' && query.number === '1' )
			.reply( 200, { comments: comments( 151, 151 ), found: 2 } );
		mockThread( comments( 102, 151 ), 201 );
		nock( BASE )
			.get( '/rest/v1.1/sites/123/posts/456/replies' )
			.query( ( query ) => !! query.before )
			.reply( 200, { comments: comments( 53, 102 ), found: 201 } );

		renderComments( { commentCount: 200 } );
		await screen.findByText( '200 comments' );

		await act( () => pollForNewComments() );

		expect( await screen.findByText( '201 comments' ) ).toBeVisible();
	} );
} );
