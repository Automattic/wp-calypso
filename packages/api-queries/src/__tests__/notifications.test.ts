import { QueryClient } from '@tanstack/react-query';
import { vi } from 'vitest';
import {
	notificationCommentMutation,
	notificationFollowMutation,
	notificationLikeMutation,
	notificationPageQuery,
	notificationReplyUrlQuery,
	notificationSuggestionsQuery,
	notificationUnreadIdsQuery,
	replyToNotificationMutation,
} from '../notifications';

const provider = vi.hoisted( () => ( {
	req: { get: vi.fn(), put: vi.fn(), post: vi.fn(), del: vi.fn() },
} ) );
vi.mock( 'calypso/lib/wp', () => ( { default: provider } ) );

describe( 'notification requests', () => {
	beforeEach( () => vi.resetAllMocks() );
	it( 'keeps page metadata and does not persist the response', async () => {
		const client = new QueryClient();
		const page = { notes: [ { id: 1 } ], last_seen_time: 42 };
		provider.req.get.mockResolvedValue( page );
		const options = notificationPageQuery( { unread: 1 } );
		expect( options.meta?.persist ).toBe( false );
		await expect( client.fetchQuery( options ) ).resolves.toEqual( page );
		expect( provider.req.get ).toHaveBeenCalledWith(
			{ path: '/notifications/', apiVersion: '1.1' },
			{ unread: 1 }
		);
	} );

	it( 'keeps both links and newer counts independent', () => {
		const key = ( link: string, newest: string ) =>
			notificationUnreadIdsQuery( 200, link, newest ).queryKey;
		expect( key( 'panel', '1' ) ).not.toEqual( key( 'page', '1' ) );
		expect( key( 'panel', '1' ) ).not.toEqual( key( 'panel', '2' ) );
	} );

	it( 'looks up a reply and suggestions on the requested site', async () => {
		const client = new QueryClient();

		provider.req.get
			.mockResolvedValueOnce( { URL: '/reply' } )
			.mockResolvedValueOnce( { suggestions: [] } );
		await expect( client.fetchQuery( notificationReplyUrlQuery( 1, 2 ) ) ).resolves.toBe(
			'/reply'
		);
		await client.fetchQuery( notificationSuggestionsQuery( 1 ) );
		expect( provider.req.get.mock.calls ).toEqual( [
			[ '/sites/1/comments/2' ],
			[ { path: '/users/suggest', apiVersion: '1' }, { site_id: 1 } ],
		] );
	} );

	it( 'sends follows and unfollows through the shared wpcom client', async () => {
		const client = new QueryClient();

		const options = notificationFollowMutation( 22 );
		await client.getMutationCache().build( client, options ).execute( true );
		await client.getMutationCache().build( client, options ).execute( false );
		expect( provider.req.put ).toHaveBeenCalledWith( '/sites/22/follows/new' );
		expect( provider.req.del ).toHaveBeenCalledWith( '/sites/22/follows/mine/delete' );
	} );

	it.each( [
		{ target: { siteId: 22, postId: 3 }, path: '/sites/22/posts/3' },
		{ target: { siteId: 22, commentId: 4 }, path: '/sites/22/comments/4' },
	] )( 'likes and unlikes $path', async ( { target, path } ) => {
		const client = new QueryClient();
		const options = notificationLikeMutation( target );
		await client.getMutationCache().build( client, options ).execute( true );
		await client.getMutationCache().build( client, options ).execute( false );
		expect( provider.req.post ).toHaveBeenCalledWith( `${ path }/likes/new` );
		expect( provider.req.del ).toHaveBeenCalledWith( `${ path }/likes/mine/delete` );
	} );

	it( 'retries the same reply with increasing delays', async () => {
		vi.useFakeTimers();
		try {
			const client = new QueryClient();

			provider.req.post
				.mockRejectedValueOnce( new Error( 'offline' ) )
				.mockRejectedValueOnce( new Error( 'offline' ) )
				.mockResolvedValue( {} );
			const reply = client
				.getMutationCache()
				.build( client, replyToNotificationMutation( 1 ) )
				.execute( { target: { siteId: 1, commentId: 5 }, content: 'Thanks' } );
			await vi.advanceTimersByTimeAsync( 1999 );
			expect( provider.req.post ).toHaveBeenCalledTimes( 1 );
			await vi.advanceTimersByTimeAsync( 4000 );
			expect( provider.req.post ).toHaveBeenCalledTimes( 2 );
			await vi.advanceTimersByTimeAsync( 1 );
			await reply;
			expect( provider.req.post ).toHaveBeenCalledTimes( 3 );
			expect( provider.req.post ).toHaveBeenLastCalledWith(
				'/sites/1/comments/5/replies/new',
				null,
				{ content: 'Thanks' }
			);
		} finally {
			vi.useRealTimers();
		}
	} );

	it( 'preserves comment data when marking spam', async () => {
		const client = new QueryClient();

		provider.req.get.mockResolvedValue( { ID: 3, status: 'approved' } );
		await client
			.getMutationCache()
			.build( client, notificationCommentMutation() )
			.execute( { siteId: 2, commentId: 3, status: 'spam' } );
		expect( provider.req.put ).toHaveBeenCalledWith(
			'/sites/2/comments/3',
			{},
			{ ID: 3, status: 'spam' }
		);
	} );
} );
