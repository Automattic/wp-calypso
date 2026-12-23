/**
 * @vitest-environment jsdom
 */
import { browserLocation } from '@automattic/calypso-url';
import store from 'store';
import { vi } from 'vitest';
import { tokenRedirect } from '../controller';
import type { Context } from '@automattic/calypso-router';

vi.mock( 'calypso/a8c-for-agencies/components/a4a-page-view-tracker', () => ( {
	default: () => null,
} ) );
vi.mock( '../primary/agency-signup', () => ( { default: () => null } ) );
vi.mock( '../primary/agency-signup-finish', () => ( { default: () => null } ) );
vi.mock( '../signup-v2', () => ( { default: () => null } ) );

function visit( hash: Record< string, string >, userId: number | null = null ) {
	const reduxStore = { getState: () => ( { currentUser: { id: userId } } ) };
	tokenRedirect( { hash, store: reduxStore } as unknown as Context, vi.fn() );
}

describe( 'tokenRedirect', () => {
	beforeEach( () => {
		vi.spyOn( browserLocation, 'replace' ).mockImplementation( () => {} );
		store.set( 'wpcom_token', 'existing' );
	} );

	afterEach( () => {
		store.remove( 'wpcom_token' );
		store.remove( 'wpcom_token_expires_in' );
		window.sessionStorage.clear();
		vi.restoreAllMocks();
	} );

	test( 'ignores a token that comes without a state', () => {
		window.sessionStorage.setItem( 'wpcom_oauth_state', 'abc' );
		visit( { access_token: 'new', expires_in: '3600' } );

		expect( store.get( 'wpcom_token' ) ).toBe( 'existing' );
		expect( browserLocation.replace ).toHaveBeenCalledWith( '/signup/finish' );
	} );

	test( 'ignores a token whose state does not match', () => {
		window.sessionStorage.setItem( 'wpcom_oauth_state', 'abc' );
		visit( { access_token: 'new', expires_in: '3600', state: 'other' } );

		expect( store.get( 'wpcom_token' ) ).toBe( 'existing' );
		expect( browserLocation.replace ).toHaveBeenCalledWith( '/signup/finish' );
	} );

	test( 'shows the form when the state does not match and the user is logged in', () => {
		visit( { access_token: 'new', expires_in: '3600', state: 'other' }, 1 );

		expect( store.get( 'wpcom_token' ) ).toBe( 'existing' );
		expect( browserLocation.replace ).toHaveBeenCalledWith( '/signup' );
	} );

	test( 'ignores a state whose sign-in ended in an error', () => {
		window.sessionStorage.setItem( 'wpcom_oauth_state', 'abc' );
		visit( { error: 'access_denied', state: 'abc' } );
		expect( browserLocation.replace ).toHaveBeenCalledWith( '/signup' );

		visit( { access_token: 'new', state: 'abc' } );
		expect( store.get( 'wpcom_token' ) ).toBe( 'existing' );
	} );

	test( 'ignores a state that was already used', () => {
		window.sessionStorage.setItem( 'wpcom_oauth_state', 'abc' );
		visit( { access_token: 'first', state: 'abc' } );
		vi.mocked( browserLocation.replace ).mockClear();

		visit( { access_token: 'new', state: 'abc' } );

		expect( store.get( 'wpcom_token' ) ).toBe( 'first' );
		expect( browserLocation.replace ).toHaveBeenCalledWith( '/signup/finish' );
	} );

	test( 'stores the token and finishes signup when the state matches', () => {
		window.sessionStorage.setItem( 'wpcom_oauth_state', 'abc' );
		visit( { access_token: 'new', expires_in: '3600', state: 'abc' } );

		expect( store.get( 'wpcom_token' ) ).toBe( 'new' );
		expect( store.get( 'wpcom_token_expires_in' ) ).toBe( '3600' );
		expect( window.sessionStorage.getItem( 'wpcom_oauth_state' ) ).toBeNull();
		expect( browserLocation.replace ).toHaveBeenCalledWith( '/signup/finish' );
	} );
} );
