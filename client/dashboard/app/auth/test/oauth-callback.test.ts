/**
 * @vitest-environment jsdom
 */
import { browserLocation } from '@automattic/calypso-url';
import store from 'store';
import { vi } from 'vitest';
import { handleOAuthCallback } from '../oauth-callback';

describe( 'handleOAuthCallback', () => {
	beforeEach( () => {
		vi.spyOn( browserLocation, 'replace' ).mockImplementation( () => {} );
	} );

	function visit( {
		pathname = '/oauth/token',
		search = '?next=%2Foverview',
		hash = '#access_token=token&expires_in=3600&state=abc',
	}: { pathname?: string; search?: string; hash?: string } = {} ) {
		window.history.replaceState( null, '', `${ pathname }${ search }${ hash }` );
	}

	afterEach( () => {
		delete window.isSupportSession;
		store.remove( 'wpcom_token' );
		store.remove( 'wpcom_token_expires_in' );
		window.sessionStorage.clear();
		vi.restoreAllMocks();
		window.history.replaceState( null, '', '/' );
	} );

	test( 'leaves other pages alone', () => {
		visit( { pathname: '/overview' } );

		expect( handleOAuthCallback() ).toBe( false );
		expect( browserLocation.replace ).not.toHaveBeenCalled();
	} );

	test( 'rejects a state that does not match the one the flow stored', () => {
		window.sessionStorage.setItem( 'wpcom_oauth_state', 'other' );
		visit();

		expect( handleOAuthCallback() ).toBe( true );
		expect( store.get( 'wpcom_token' ) ).toBeUndefined();
		expect( browserLocation.replace ).toHaveBeenCalledWith( '/' );
	} );

	test( 'saves the token and continues to the next page', () => {
		window.sessionStorage.setItem( 'wpcom_oauth_state', 'abc' );
		visit();

		expect( handleOAuthCallback() ).toBe( true );
		expect( store.get( 'wpcom_token' ) ).toBe( 'token' );
		expect( store.get( 'wpcom_token_expires_in' ) ).toBe( '3600' );
		expect( window.sessionStorage.getItem( 'wpcom_oauth_state' ) ).toBeNull();
		expect( browserLocation.replace ).toHaveBeenCalledWith( 'https://example.com/overview' );
	} );

	test( 'keeps a token obtained in a support session in the tab', () => {
		window.sessionStorage.setItem( 'wpcom_oauth_state', 'abc' );
		window.isSupportSession = true;
		visit();

		expect( handleOAuthCallback() ).toBe( true );
		expect( window.sessionStorage.getItem( 'wpcom_token' ) ).toBe( 'token' );
		expect( store.get( 'wpcom_token' ) ).toBeUndefined();
	} );

	test( 'keeps the token in the tab when the flow started in a support session', () => {
		window.sessionStorage.setItem( 'wpcom_oauth_state', 'abc' );
		window.sessionStorage.setItem( 'wpcom_oauth_support_session', '1' );
		visit();

		expect( handleOAuthCallback() ).toBe( true );
		expect( window.sessionStorage.getItem( 'wpcom_token' ) ).toBe( 'token' );
		expect( store.get( 'wpcom_token' ) ).toBeUndefined();
	} );

	test( 'sends an unsafe next page to the root', () => {
		window.sessionStorage.setItem( 'wpcom_oauth_state', 'abc' );
		visit( { search: '?next=https%3A%2F%2Fevil.example' } );

		expect( handleOAuthCallback() ).toBe( true );
		expect( browserLocation.replace ).toHaveBeenCalledWith( '/' );
	} );

	test( 'keeps a next page whose path starts with two slashes on this site', () => {
		window.sessionStorage.setItem( 'wpcom_oauth_state', 'abc' );
		visit( { search: '?next=%2F.%2F%2Fevil.example' } );

		expect( handleOAuthCallback() ).toBe( true );
		expect( browserLocation.replace ).toHaveBeenCalledWith( 'https://example.com//evil.example' );
	} );
} );
