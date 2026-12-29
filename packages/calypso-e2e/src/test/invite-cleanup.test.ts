import nock from 'nock';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanUpInvites } from '../invite-cleanup';
import { RestAPIClient } from '../rest-api-client';
import type { AllInvitesResponse } from '../types';

const siteID = 4823;
const ownEmail = 'own@test.com';
const HOUR_MS = 60 * 60 * 1000;

const client = new RestAPIClient(
	{ username: 'fake_user', password: 'fake_password' },
	'fake_bearer_token'
);
const listURL = client.getRequestURL( '1.1', `/sites/${ siteID }/invites` );
const deleteURL = client.getRequestURL( '2', `/sites/${ siteID }/invites/delete`, 'wpcom' );

interface InviteOptions {
	email?: string | false;
	ageHours?: number;
	isPending?: boolean;
}

const invite = (
	key: string,
	{ email = 'other@test.com', ageHours = 1, isPending = true }: InviteOptions = {}
) => ( {
	invite_key: key,
	role: 'editor',
	is_pending: isPending,
	invite_date: new Date( Date.now() - ageHours * HOUR_MS ).toISOString(),
	user: { email },
	invited_by: { ID: 5420, login: 'test_user_88', site_ID: siteID },
} );

const mockList = ( invites: ReturnType< typeof invite >[] ) =>
	nock( listURL.origin )
		.get( listURL.pathname )
		.query( { number: '100' } )
		.reply( 200, { found: invites.length, invites, links: [] } );

const mockDelete = ( invalid: string[] = [] ) => {
	const requested: string[][] = [];
	nock( deleteURL.origin )
		.post( deleteURL.pathname )
		.reply( 200, async ( request: Request ) => {
			const { invite_ids: keys } = ( await request.json() ) as { invite_ids: string[] };
			requested.push( keys );
			return { deleted: keys.filter( ( key ) => ! invalid.includes( key ) ), invalid };
		} );
	return requested;
};

describe( 'cleanUpInvites', () => {
	let log: string[];

	beforeEach( () => {
		nock.disableNetConnect();
		log = [];
		vi.spyOn( process.stderr, 'write' ).mockImplementation( ( chunk ) => {
			log.push( String( chunk ) );
			return true;
		} );
	} );

	afterEach( () => {
		vi.useRealTimers();
		vi.restoreAllMocks();
		nock.cleanAll();
		nock.enableNetConnect();
	} );

	test( 'deletes own invites first, then any left pending for over 24 hours', async () => {
		mockList( [
			invite( 'other-recent', { ageHours: 23 } ),
			invite( 'other-stale', { ageHours: 25 } ),
			// The API hides the email once an account exists for it.
			invite( 'signed-up-stale', { email: false, ageHours: 25 } ),
			invite( 'own', { email: ownEmail } ),
			invite( 'accepted', { email: ownEmail, ageHours: 25, isPending: false } ),
		] );
		const requested = mockDelete();

		await cleanUpInvites( client, siteID, [ ownEmail ] );

		expect( requested ).toEqual( [ [ 'own', 'other-stale', 'signed-up-stale' ] ] );
		expect( log.join( '' ) ).toContain( 'swept 2 leaked invite(s)' );
	} );

	test( 'makes no request when the suite created no invites', async () => {
		const list = mockList( [ invite( 'other-stale', { ageHours: 25 } ) ] );

		await cleanUpInvites( client, siteID, [] );

		expect( list.isDone() ).toBe( false );
		expect( log ).toEqual( [] );
	} );

	test( 'sends no delete when nothing needs deleting', async () => {
		mockList( [ invite( 'other-recent' ) ] );
		const requested = mockDelete();

		await cleanUpInvites( client, siteID, [ ownEmail ] );

		expect( requested ).toEqual( [] );
		expect( log ).toEqual( [] );
	} );

	test( 'reports own invites it could not delete, but not ones another run swept first', async () => {
		mockList( [ invite( 'own', { email: ownEmail } ), invite( 'other-stale', { ageHours: 25 } ) ] );
		mockDelete( [ 'own', 'other-stale' ] );

		await cleanUpInvites( client, siteID, [ ownEmail ] );

		expect( log ).toHaveLength( 1 );
		expect( log[ 0 ] ).toContain( 'could not delete 1 invite(s): own' );
	} );

	test( 'logs a failed list and deletes nothing', async () => {
		nock( listURL.origin )
			.get( listURL.pathname )
			.query( true )
			.reply( 401, { error: 'unauthorized', message: 'No permission.' } );
		const requested = mockDelete();

		await expect( cleanUpInvites( client, siteID, [ ownEmail ] ) ).resolves.toBeUndefined();

		expect( requested ).toEqual( [] );
		expect( log.join( '' ) ).toContain( 'unauthorized: No permission.' );
	} );

	test( 'logs a failed delete without throwing', async () => {
		mockList( [ invite( 'own', { email: ownEmail } ) ] );
		nock( deleteURL.origin )
			.post( deleteURL.pathname )
			.reply( 403, {
				code: 'unauthorized',
				message: 'No permission.',
				data: { status: 403 },
			} );

		await expect( cleanUpInvites( client, siteID, [ ownEmail ] ) ).resolves.toBeUndefined();

		expect( log.join( '' ) ).toContain( 'unauthorized: No permission.' );
	} );

	test( 'gives up on a stalled API, and deletes nothing if it answers later', async () => {
		vi.useFakeTimers();
		let answer: ( invites: AllInvitesResponse ) => void = () => {};
		vi.spyOn( client, 'getInvites' ).mockReturnValue(
			new Promise( ( resolve ) => {
				answer = resolve;
			} )
		);
		const deleteInvites = vi.spyOn( client, 'deleteInvites' );

		const cleanup = cleanUpInvites( client, siteID, [ ownEmail ] );
		await vi.advanceTimersByTimeAsync( 15 * 1000 );
		await cleanup;
		answer( [ invite( 'own', { email: ownEmail } ) ] );
		await vi.advanceTimersByTimeAsync( 0 );

		expect( log.join( '' ) ).toContain( 'timed out' );
		expect( deleteInvites ).not.toHaveBeenCalled();
	} );
} );
