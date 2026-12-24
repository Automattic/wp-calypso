import { getTrackingPrefs, recordTracksEvent } from '@automattic/calypso-analytics';
import { vi } from 'vitest';
import {
	readMcpOAuthHandoff,
	saveMcpOAuthHandoff,
	type McpOAuthAttempt,
} from '../mcp-oauth-attempt';
import { recordMcpOAuthStep, type McpOAuthStep } from '../mcp-oauth-step';

vi.mock( '@automattic/calypso-analytics', () => ( {
	getTrackingPrefs: vi.fn(),
	recordTracksEvent: vi.fn(),
} ) );

const now = 1800000000;
const attempt: McpOAuthAttempt = {
	attempt_id: 'a'.repeat( 32 ),
	integration: 'chatgpt',
	expires: now + 900,
};
const eventName = 'calypso_mcp_oauth_login_step';
const defaults = {
	site_context_source: 'none',
	attempt_id: attempt.attempt_id,
	integration: 'chatgpt',
	method: 'unknown',
	entry: 'unknown',
	path: 'unknown',
};
const visible = { step: 'login_visible', result: 'shown' } as const;

beforeEach( () => {
	vi.clearAllMocks();
	vi.spyOn( Date, 'now' ).mockReturnValue( now * 1000 );
	vi.mocked( getTrackingPrefs ).mockReturnValue( {
		ok: true,
		buckets: { essential: true, analytics: true, advertising: false },
	} );
} );

afterEach( () => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
} );

describe( 'recordMcpOAuthStep', () => {
	it.each( [
		[ '?error=access_denied', '', true ],
		[ '?code=fixture&state=fixture', '?error=server_error', true ],
		[ '?error=arbitrary-message', '', false ],
		[ '?%65rror=arbitrary-message', '', false ],
		[ '?error=access_denied&ERROR=other', '', false ],
		[ '?redirect_to=https%3A%2F%2Fexample.com%2F%3Ferror%3Dother', '', false ],
		[ '', '?error=other', false ],
		[ '?error=%xy', '', false ],
	] as const )( 'guards error text in Tracks metadata (%s, %s)', ( search, referrer, expected ) => {
		vi.stubGlobal( 'document', {
			location: { href: 'https://example.com/log-in' + search },
			referrer: referrer && 'https://example.com/' + referrer,
		} );
		recordMcpOAuthStep( attempt, visible );
		expect( recordTracksEvent ).toHaveBeenCalledTimes( expected ? 1 : 0 );
	} );

	it( 'projects only the approved properties from both inputs and keeps the actual method separate', () => {
		const context = { ...attempt, state: 'ignored', signature: 'ignored' };
		const event = {
			step: 'exchange',
			result: 'failure',
			method: 'google',
			entry: 'manual',
			path: 'linking',
			reason: 'exchange_failed',
			integration: 'claude',
			attempt_id: 'b'.repeat( 32 ),
			error: 'ignored',
			redirect_to: 'ignored',
		} as const;

		expect( recordMcpOAuthStep( context, event ) ).toBeUndefined();
		expect( vi.mocked( recordTracksEvent ).mock.calls ).toStrictEqual( [
			[
				eventName,
				{
					site_context_source: 'none',
					attempt_id: attempt.attempt_id,
					integration: 'chatgpt',
					step: 'exchange',
					result: 'failure',
					method: 'google',
					entry: 'manual',
					path: 'linking',
					reason: 'exchange_failed',
				},
			],
		] );
	} );

	it.each( [
		visible,
		{ step: 'signup_visible', result: 'shown' },
		{ step: 'method_selected', result: 'selected', method: 'apple' },
		{ step: 'provider_handoff', result: 'started', method: 'chatgpt', entry: 'auto' },
		{ step: 'provider_return', result: 'returned' },
		{ step: 'provider_return', result: 'failure' },
		{ step: 'provider_return', result: 'cancel', reason: 'provider_cancel' },
		{ step: 'exchange', result: 'success', method: 'google' },
		{ step: 'social_login', result: 'success', method: 'claude' },
		{ step: 'social_login', result: 'failure' },
		{ step: 'email_request', result: 'started', method: 'email_code' },
		{ step: 'email_request', result: 'success', path: 'new' },
		{ step: 'email_request', result: 'failure' },
		{ step: 'email_verify', result: 'required', method: 'email_link' },
		{ step: 'email_verify', result: 'started' },
		{ step: 'email_verify', result: 'success' },
		{ step: 'email_verify', result: 'failure', reason: 'verification_failed' },
		{ step: 'password', result: 'required', method: 'password' },
		{ step: 'password', result: 'started' },
		{ step: 'password', result: 'success' },
		{ step: 'password', result: 'failure' },
		{ step: 'two_factor', result: 'required' },
		{ step: 'two_factor', result: 'started' },
		{ step: 'two_factor', result: 'success' },
		{ step: 'two_factor', result: 'failure', method: 'other', reason: 'other' },
		{ step: 'signup_prompt', result: 'shown' },
		{ step: 'signup_choice', result: 'selected', method: 'github' },
		{ step: 'signup_choice', result: 'switch', path: 'existing' },
		{ step: 'account_create', result: 'started', method: 'email' },
		{ step: 'account_create', result: 'success', path: 'new' },
		{ step: 'account_create', result: 'switch', method: 'email', path: 'existing' },
		{ step: 'account_create', result: 'failure', reason: 'creation_failed' },
		{ step: 'ownership_proof', result: 'required', path: 'linking' },
		{ step: 'link_choice', result: 'shown' },
		{ step: 'link_choice', result: 'selected' },
		{ step: 'link_choice', result: 'cancel' },
		{ step: 'link_choice', result: 'switch', path: 'linking' },
		{ step: 'link', result: 'started' },
		{ step: 'link', result: 'success' },
		{ step: 'link', result: 'failure', reason: 'link_failed' },
		{ step: 'signed_in', result: 'success', method: 'passkey', path: 'new' },
	] satisfies McpOAuthStep[] )(
		'records $step.$result with defaults for absent fields',
		( event ) => {
			recordMcpOAuthStep( attempt, event );
			expect( vi.mocked( recordTracksEvent ).mock.calls ).toStrictEqual( [
				[ eventName, { ...defaults, ...event } ],
			] );
		}
	);

	it( 'rechecks expiry on every result, without reusing the last attempt or suppressing retries', () => {
		const other = { ...attempt, integration: 'claude', attempt_id: 'b'.repeat( 32 ) } as const;
		recordMcpOAuthStep( attempt, visible );
		recordMcpOAuthStep( null, visible );
		recordMcpOAuthStep( other, visible );
		recordMcpOAuthStep( undefined, visible );
		recordMcpOAuthStep( attempt, visible );
		vi.mocked( Date.now ).mockReturnValue( attempt.expires * 1000 );
		recordMcpOAuthStep( attempt, { step: 'signed_in', result: 'success' } );

		expect( vi.mocked( recordTracksEvent ).mock.calls ).toStrictEqual( [
			[ eventName, { ...defaults, ...visible } ],
			[
				eventName,
				{ ...defaults, ...visible, integration: 'claude', attempt_id: other.attempt_id },
			],
			[ eventName, { ...defaults, ...visible } ],
		] );
	} );

	it( 'rejects malformed context and unsupported step/result pairs from JavaScript callers', () => {
		for ( const context of [
			{ ...attempt, integration: 'other' },
			{ ...attempt, attempt_id: 'invalid' },
			{ ...attempt, expires: now + 1201 },
		] ) {
			recordMcpOAuthStep( context as McpOAuthAttempt, visible );
		}
		for ( const event of [
			{ step: 'login_returned', result: 'success' },
			{ step: 'provider_return', result: 'success' },
			{ step: 'email_request', result: 'required' },
			{ step: 'signed_in', result: 'failure' },
			{ step: 'constructor', result: 'shown' },
			{ step: [ 'login_visible' ], result: 'shown' },
			{ step: 'login_visible', result: [ 'shown' ] },
		] ) {
			recordMcpOAuthStep( attempt, event as McpOAuthStep );
		}
		expect( recordTracksEvent ).not.toHaveBeenCalled();
	} );

	it( 'replaces untrusted dimensions with unknown and omits an unlisted reason', () => {
		const event: unknown = {
			...visible,
			method: [ 'google' ],
			entry: 'unsupported',
			path: { value: 'new' },
			reason: 'unregistered',
		};
		recordMcpOAuthStep( attempt, event as McpOAuthStep );
		expect( vi.mocked( recordTracksEvent ).mock.calls ).toStrictEqual( [
			[ eventName, { ...defaults, ...visible } ],
		] );
	} );

	it( 'skips opted-out events and ignores preference and sender failures', () => {
		vi.mocked( getTrackingPrefs )
			.mockReturnValueOnce( {
				ok: true,
				buckets: { essential: true, analytics: false, advertising: true },
			} )
			.mockImplementationOnce( () => {
				throw new Error( 'Preferences unavailable' );
			} );
		recordMcpOAuthStep( attempt, visible );
		recordMcpOAuthStep( attempt, visible );
		expect( recordTracksEvent ).not.toHaveBeenCalled();

		vi.mocked( recordTracksEvent ).mockImplementationOnce( () => {
			throw new Error( 'Analytics unavailable' );
		} );
		expect( recordMcpOAuthStep( attempt, visible ) ).toBeUndefined();
		expect( recordTracksEvent ).toHaveBeenCalledTimes( 1 );
	} );
} );

describe( 'provider departure evidence', () => {
	const key = 'mcp_oauth_handoff';
	const left = { step: 'provider_handoff', result: 'started', method: 'claude' } as const;
	const stub = () => {
		const values = new Map< string, string >();
		const storage = {
			getItem: vi.fn( ( name: string ) => values.get( name ) ?? null ),
			setItem: vi.fn( ( name: string, value: string ) => values.set( name, value ) ),
			removeItem: vi.fn( ( name: string ) => values.delete( name ) ),
		};
		vi.stubGlobal( 'window', { sessionStorage: storage } );
		return { storage, values };
	};

	it( 'stores only a comparison digest and the departure deadline', () => {
		const { storage, values } = stub();
		recordMcpOAuthStep( { ...attempt, state: 'ignored' } as McpOAuthAttempt, left );
		expect( storage.setItem ).toHaveBeenCalledOnce();
		expect( [ ...values.keys() ] ).toEqual( [ key ] );
		expect( JSON.parse( values.get( key ) ?? '' ) ).toStrictEqual( {
			digest: expect.stringMatching( /^[a-f0-9]{64}$/ ),
			expires: attempt.expires,
		} );
		expect( values.get( key ) ).not.toContain( attempt.attempt_id );
		expect( readMcpOAuthHandoff( 'claude', attempt ) ).toEqual( attempt );
		expect( readMcpOAuthHandoff( 'chatgpt', attempt ) ).toBeNull();
		recordMcpOAuthStep( null, left );
		expect( values.size ).toBe( 0 );
		expect( storage.setItem ).toHaveBeenCalledOnce();
	} );

	it( 'can only confirm a live destination after navigation', async () => {
		const { values } = stub();
		recordMcpOAuthStep( attempt, left );
		const saved = values.get( key );
		vi.resetModules();
		const { readMcpOAuthHandoff: read } = await import( '../mcp-oauth-attempt' );
		expect( read( 'claude', null ) ).toBeNull();
		expect( read( 'claude', { ...attempt, expires: now } ) ).toBeNull();
		expect( read( 'claude', { ...attempt, attempt_id: 'b'.repeat( 32 ) } ) ).toBeNull();
		expect( read( 'claude', { ...attempt, integration: 'claude' } ) ).toBeNull();
		expect( read( 'claude', { ...attempt } ) ).toEqual( attempt );
		expect( values.get( key ) ).toBe( saved );
	} );

	it( 'rejects a changed deadline or digest, even alongside matching legacy fields', () => {
		const { values } = stub();
		const origin = { ...attempt, expires: now + 60 };
		recordMcpOAuthStep( origin, left );
		expect( readMcpOAuthHandoff( 'claude', attempt ) ).toEqual( origin );
		const saved = JSON.parse( values.get( key ) ?? '' );
		for ( const record of [
			{ ...saved, expires: now + 120 },
			{ ...saved, expires: now + 30 },
			{ ...saved, expires: String( origin.expires ) },
			{ ...saved, digest: '0'.repeat( 64 ) },
			{ ...origin, method: 'claude', digest: null },
		] ) {
			values.set( key, JSON.stringify( record ) );
			expect( readMcpOAuthHandoff( 'claude', attempt ) ).toBeNull();
		}
	} );

	it( 'binds the first local deadline even when the clock moves back on return', () => {
		const { values } = stub();
		const slow = { ...attempt, expires: now + 1200 };
		saveMcpOAuthHandoff( slow, 'claude' );
		expect( JSON.parse( values.get( key ) ?? '' ).expires ).toBe( now + 900 );
		vi.mocked( Date.now ).mockReturnValue( ( now - 60 ) * 1000 );
		expect( readMcpOAuthHandoff( 'claude', attempt ) ).toEqual( {
			...attempt,
			expires: now + 840,
		} );
		vi.mocked( Date.now ).mockReturnValue( ( now + 900 ) * 1000 );
		expect( readMcpOAuthHandoff( 'claude', slow ) ).toBeNull();
	} );

	it( 'writes only known values, even when called directly', () => {
		const { storage, values } = stub();
		const save = saveMcpOAuthHandoff as ( origin: unknown, method: unknown ) => void;
		const secret = 'https://example.com/?code=secret';
		for ( const method of [ secret, 'password', 'unknown', '', undefined, null, [ 'claude' ] ] ) {
			save( attempt, method );
		}
		for ( const field of [ 'attempt_id', 'integration', 'expires' ] ) {
			save( { ...attempt, [ field ]: secret }, 'claude' );
		}
		for ( const expires of [ now, now + 1.5, now + 1201, String( attempt.expires ), null ] ) {
			save( { ...attempt, expires }, 'claude' );
		}
		expect( storage.setItem ).not.toHaveBeenCalled();
		save( { ...attempt, code: secret }, 'claude' );
		expect( values.get( key ) ).not.toContain( 'secret' );
		expect( readMcpOAuthHandoff( 'claude', attempt ) ).toEqual( attempt );
	} );

	it( 'does not touch storage for any other step', () => {
		const { storage } = stub();
		recordMcpOAuthStep( attempt, visible );
		recordMcpOAuthStep( attempt, { step: 'provider_return', result: 'returned' } );
		expect( recordTracksEvent ).toHaveBeenCalledTimes( 2 );
		for ( const access of Object.values( storage ) ) {
			expect( access ).not.toHaveBeenCalled();
		}
	} );

	it.each( [
		[ 'an expired attempt', { expires: now }, {} ],
		[ 'a malformed attempt', { attempt_id: 'https://example.com/' }, {} ],
		[ 'a method that is not a provider', {}, { method: 'password' } ],
		[ 'an arbitrary method', {}, { method: 'https://example.com/' } ],
		[ 'no method', {}, { method: undefined } ],
		[ 'an unsupported result', {}, { result: 'returned' } ],
	] )( 'drops earlier evidence and saves none for %s', ( label, origin, event ) => {
		const { storage, values } = stub();
		recordMcpOAuthStep( attempt, left );
		recordMcpOAuthStep( { ...attempt, ...origin }, { ...left, ...event } as McpOAuthStep );
		expect( values.size ).toBe( 0 );
		expect( storage.setItem ).toHaveBeenCalledOnce();
	} );

	it( 'drops earlier evidence when analytics is off, unavailable or fails', () => {
		const { values } = stub();
		const failures = [
			() =>
				vi.mocked( getTrackingPrefs ).mockReturnValueOnce( {
					ok: true,
					buckets: { essential: true, analytics: false, advertising: true },
				} ),
			() =>
				vi.mocked( getTrackingPrefs ).mockImplementationOnce( () => {
					throw new Error( 'Preferences unavailable' );
				} ),
			() =>
				vi.mocked( recordTracksEvent ).mockImplementationOnce( () => {
					throw new Error( 'Analytics unavailable' );
				} ),
		];
		for ( const fail of failures ) {
			recordMcpOAuthStep( attempt, left );
			expect( values.size ).toBe( 1 );
			fail();
			expect( recordMcpOAuthStep( attempt, left ) ).toBeUndefined();
			expect( values.size ).toBe( 0 );
		}
	} );

	it( 'still records the step without usable storage', () => {
		recordMcpOAuthStep( attempt, left );
		expect( readMcpOAuthHandoff( 'claude', attempt ) ).toBeNull();
		vi.stubGlobal( 'window', {
			get sessionStorage() {
				throw new Error( 'Denied' );
			},
		} );
		recordMcpOAuthStep( attempt, left );
		expect( readMcpOAuthHandoff( 'claude', attempt ) ).toBeNull();
		expect( recordTracksEvent ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'leaves no stale departure when the replacement write fails', () => {
		const { storage } = stub();
		recordMcpOAuthStep( attempt, left );
		expect( readMcpOAuthHandoff( 'claude', attempt ) ).toEqual( attempt );
		storage.setItem.mockImplementationOnce( () => {
			throw new Error( 'Storage full' );
		} );
		recordMcpOAuthStep( attempt, left );
		expect( readMcpOAuthHandoff( 'claude', attempt ) ).toBeNull();
		expect( recordTracksEvent ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'reads only a complete, live record', () => {
		const { values } = stub();
		recordMcpOAuthStep( attempt, left );
		expect( readMcpOAuthHandoff( 'claude', attempt ) ).toEqual( attempt );
		const { digest, expires } = JSON.parse( values.get( key ) ?? '' );
		for ( const value of [
			'',
			'{',
			'null',
			'[]',
			'"claude"',
			JSON.stringify( { digest } ),
			JSON.stringify( { expires } ),
			JSON.stringify( { method: 'claude' } ),
			JSON.stringify( { ...attempt, method: 'claude', attempt_id: 'other' } ),
			JSON.stringify( { ...attempt, method: 'claude', expires: now } ),
			JSON.stringify( { ...attempt, method: 'claude', expires: now + 86400 } ),
		] ) {
			values.set( key, value );
			expect( readMcpOAuthHandoff( 'claude', attempt ) ).toBeNull();
		}
	} );
} );
