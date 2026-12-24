/**
 * @vitest-environment jsdom
 */
import { recordTracksEvent } from '@automattic/calypso-analytics';
import { waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import {
	getMcpOAuthQuery,
	getRecordedSteps,
} from 'calypso/login/magic-login/test/fixtures/mcp-oauth-query';
import { fetchMagicLoginAuthenticate } from '../actions';

vi.mock( '@automattic/calypso-analytics', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	getTrackingPrefs: () => ( { buckets: { analytics: true } } ),
	recordTracksEvent: vi.fn(),
} ) );

const dispatchAuthenticate = ( blackboxSessionId, email ) => {
	fetchMagicLoginAuthenticate(
		'a-token',
		'',
		null,
		true,
		blackboxSessionId,
		email
	)( vi.fn(), () => ( {} ) );
	return new URLSearchParams( globalThis.fetch.mock.calls[ 0 ][ 1 ].body );
};

describe( 'fetchMagicLoginAuthenticate', () => {
	beforeEach( () => {
		globalThis.fetch = vi.fn( () => new Promise( () => {} ) );
	} );

	it( 'sends the Blackbox session id when available', () => {
		const body = dispatchAuthenticate( 'ABCDEFGHIJKLMNOPQRSTuv' );

		expect( body.get( 'blackbox_session_id' ) ).toBe( 'ABCDEFGHIJKLMNOPQRSTuv' );
	} );

	it( 'sends no Blackbox session without a session id', () => {
		const body = dispatchAuthenticate( null );

		expect( body.has( 'blackbox_session_id' ) ).toBe( false );
	} );

	it( 'sends the link email when given', () => {
		const body = dispatchAuthenticate( null, 'user@example.com' );

		expect( body.get( 'email' ) ).toBe( 'user@example.com' );
	} );

	it( 'sends no email without one', () => {
		const body = dispatchAuthenticate( null );

		expect( body.has( 'email' ) ).toBe( false );
	} );
} );

describe( 'fetchMagicLoginAuthenticate MCP OAuth steps', () => {
	const authenticate = ( isMagicCode, query ) =>
		fetchMagicLoginAuthenticate(
			'a-token',
			'',
			null,
			isMagicCode
		)( vi.fn(), () => ( {
			route: { query: { current: query } },
		} ) );
	const steps = () => getRecordedSteps( vi.mocked( recordTracksEvent ) );
	const common = { step: 'email_verify', entry: 'unknown', path: 'unknown' };

	beforeEach( () => {
		vi.mocked( recordTracksEvent ).mockClear();
	} );

	it.each( [
		[ 'email_link', false ],
		[ 'email_code', true ],
	] )( 'records a verified %s', async ( method, isMagicCode ) => {
		globalThis.fetch = vi.fn().mockResolvedValue( { ok: true, json: async () => ( {} ) } );

		authenticate( isMagicCode, getMcpOAuthQuery() );

		await waitFor( () => expect( steps() ).toHaveLength( 2 ) );
		expect( steps() ).toEqual( [
			{ ...common, method, result: 'started' },
			{ ...common, method, result: 'success' },
		] );
	} );

	it( 'records a rejected link', async () => {
		globalThis.fetch = vi
			.fn()
			.mockResolvedValue( { ok: false, status: 403, text: async () => '{}' } );

		authenticate( false, getMcpOAuthQuery() );

		await waitFor( () => expect( steps() ).toHaveLength( 2 ) );
		expect( steps()[ 1 ] ).toEqual( {
			...common,
			method: 'email_link',
			result: 'failure',
			reason: 'verification_failed',
		} );
	} );

	it.each( [
		[ 'the request never reached the server', () => Promise.reject( new TypeError( 'offline' ) ) ],
		[
			'the server failed',
			() => Promise.resolve( { ok: false, status: 503, text: async () => 'Unavailable' } ),
		],
		[
			'the server limits the tries',
			() => Promise.resolve( { ok: false, status: 429, text: async () => '{}' } ),
		],
		[
			'the answer could not be read',
			() => Promise.resolve( { ok: true, json: () => Promise.reject( new SyntaxError() ) } ),
		],
	] )( 'does not call the code wrong when %s', async ( _, respond ) => {
		globalThis.fetch = vi.fn( respond );

		authenticate( true, getMcpOAuthQuery() );

		await waitFor( () => expect( steps() ).toHaveLength( 2 ) );
		expect( steps()[ 1 ] ).toEqual( {
			...common,
			method: 'email_code',
			result: 'failure',
			reason: 'other',
		} );
	} );

	it( 'records nothing for a login outside MCP', async () => {
		const dispatch = vi.fn();
		globalThis.fetch = vi.fn().mockResolvedValue( { ok: true, json: async () => ( {} ) } );

		fetchMagicLoginAuthenticate( 'a-token', '' )( dispatch, () => ( {} ) );

		await waitFor( () =>
			expect( dispatch ).toHaveBeenCalledWith(
				expect.objectContaining( { type: 'MAGIC_LOGIN_REQUEST_AUTH_SUCCESS' } )
			)
		);
		expect( steps() ).toEqual( [] );
	} );
} );
