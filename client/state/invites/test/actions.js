import { vi } from 'vitest';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import wpcom from 'calypso/lib/wp';
import { NOTICE_CREATE } from 'calypso/state/action-types';
import { fetchCurrentUser } from 'calypso/state/current-user/actions';
import { receiveSite } from 'calypso/state/sites/actions';
import { acceptInvite } from '../actions';

vi.mock( 'calypso/lib/analytics/tracks', () => ( { recordTracksEvent: vi.fn() } ) );
vi.mock( 'calypso/lib/wp', () => ( { default: { req: { get: vi.fn() } } } ) );
vi.mock( 'calypso/my-sites/invites/utils', () => ( {
	acceptedNotice: vi.fn( () => [ 'Invitation accepted', { displayOnNextPage: true } ] ),
} ) );
vi.mock( 'calypso/state/current-user/actions', () => ( {
	fetchCurrentUser: () => ( { type: 'FETCH_CURRENT_USER' } ),
} ) );
vi.mock( 'calypso/state/sites/actions', () => ( {
	receiveSite: ( site ) => ( { type: 'RECEIVE_SITE', site } ),
} ) );
vi.mock( 'calypso/state/invites/init', () => ( {} ) );

const invite = { site: { ID: 8 }, inviteKey: 'test_invite', role: 'administrator' };

beforeEach( () => {
	vi.clearAllMocks();
} );

it.each( [ undefined, { showNotices: false } ] )(
	'accepts an invite with options %j',
	async ( options ) => {
		const dispatch = vi.fn();
		const data = { site: { ID: 8 } };
		wpcom.req.get.mockResolvedValue( data );

		await expect( acceptInvite( invite, null, options )( dispatch ) ).resolves.toBe( data );
		expect( dispatch ).toHaveBeenCalledWith( receiveSite( data.site ) );
		expect( dispatch ).toHaveBeenCalledWith( fetchCurrentUser() );
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_invite_accepted', {
			is_p2_site: false,
			inviter_blog_id: 8,
		} );

		const notices = dispatch.mock.calls
			.flat()
			.filter( ( action ) => action.type === NOTICE_CREATE );
		expect(
			notices.map( ( { notice } ) => [ notice.text, notice.status, notice.displayOnNextPage ] )
		).toEqual( options ? [] : [ [ 'Invitation accepted', 'is-success', true ] ] );
	}
);

it( 'waits for the account refresh by default before completing acceptance', async () => {
	let finishRefresh;
	const refresh = new Promise( ( resolve ) => {
		finishRefresh = resolve;
	} );
	const dispatch = vi.fn( ( action ) =>
		action.type === 'FETCH_CURRENT_USER' ? refresh : action
	);
	const data = { site: { ID: 8 } };
	wpcom.req.get.mockResolvedValue( data );

	const acceptance = acceptInvite( invite, null )( dispatch );
	await Promise.resolve();
	expect( dispatch ).toHaveBeenCalledWith( fetchCurrentUser() );
	expect( recordTracksEvent ).not.toHaveBeenCalled();

	finishRefresh();
	await expect( acceptance ).resolves.toBe( data );
	expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_invite_accepted', expect.anything() );
} );

it.each( [ undefined, { showNotices: false } ] )(
	'rejects an invite with options %j',
	async ( options ) => {
		const dispatch = vi.fn();
		const error = { message: 'Invalid invitation', error: 'invalid_invite' };
		wpcom.req.get.mockRejectedValue( error );

		await expect( acceptInvite( invite, null, options )( dispatch ) ).rejects.toBe( error );
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_invite_accept_failed', {
			error: 'invalid_invite',
		} );

		const notices = dispatch.mock.calls
			.flat()
			.filter( ( action ) => action.type === NOTICE_CREATE );
		expect( notices.map( ( { notice } ) => [ notice.text, notice.status ] ) ).toEqual(
			options ? [] : [ [ error.message, 'is-error' ] ]
		);
	}
);
