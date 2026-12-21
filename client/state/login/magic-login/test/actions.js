/**
 * @vitest-environment jsdom
 */
import { vi } from 'vitest';
import { fetchMagicLoginAuthenticate } from '../actions';

const dispatchAuthenticate = ( blackboxSessionId, email ) => {
	fetchMagicLoginAuthenticate( 'a-token', '', null, true, blackboxSessionId, email )( vi.fn() );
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
