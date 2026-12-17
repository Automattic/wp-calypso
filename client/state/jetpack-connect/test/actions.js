/**
 * @vitest-environment jsdom
 */

import { vi } from 'vitest';
import wpcom from 'calypso/lib/wp';
import { SITE_RECEIVE } from 'calypso/state/action-types';
import {
	JETPACK_CONNECT_AUTHORIZE,
	JETPACK_CONNECT_AUTHORIZE_LOGIN_COMPLETE,
	JETPACK_CONNECT_AUTHORIZE_RECEIVE,
	JETPACK_CONNECT_AUTHORIZE_RECEIVE_SITE_LIST,
	JETPACK_CONNECT_CONFIRM_JETPACK_STATUS,
	JETPACK_CONNECT_DISMISS_URL_STATUS,
	JETPACK_CONNECT_RETRY_AUTH,
	JETPACK_CONNECT_SSO_AUTHORIZE_ERROR,
	JETPACK_CONNECT_SSO_AUTHORIZE_REQUEST,
	JETPACK_CONNECT_SSO_AUTHORIZE_SUCCESS,
	JETPACK_CONNECT_SSO_VALIDATION_ERROR,
	JETPACK_CONNECT_SSO_VALIDATION_REQUEST,
	JETPACK_CONNECT_SSO_VALIDATION_SUCCESS,
} from 'calypso/state/jetpack-connect/action-types';
import useNock from 'calypso/test-helpers/use-nock';
import * as actions from '../actions';

describe( '#confirmJetpackInstallStatus()', () => {
	test( 'should dispatch confirm status action when called', () => {
		const { confirmJetpackInstallStatus } = actions;
		const jetpackStatus = true;

		expect( confirmJetpackInstallStatus( jetpackStatus ) ).toEqual( {
			type: JETPACK_CONNECT_CONFIRM_JETPACK_STATUS,
			status: jetpackStatus,
		} );
	} );
} );

describe( '#dismissUrl()', () => {
	test( 'should dispatch dismiss url status action when called', () => {
		const { dismissUrl } = actions;
		const url = 'http://example.com';

		expect( dismissUrl( url ) ).toEqual( {
			type: JETPACK_CONNECT_DISMISS_URL_STATUS,
			url: url,
		} );
	} );
} );

describe( '#retryAuth()', () => {
	test( 'should dispatch redirect action when called', () => {
		const spy = vi.fn();
		const { retryAuth } = actions;
		const url = 'http://example.com';

		retryAuth( url, 0 )( spy );

		expect( spy ).toHaveBeenCalledWith( {
			type: JETPACK_CONNECT_RETRY_AUTH,
			slug: 'example.com',
			attemptNumber: 0,
		} );
	} );
} );

describe( '#authorize()', () => {
	const queryObject = {
		_wp_nonce: 'nonce',
		client_id: '12345678',
		from: 'my_jetpack_onboarding',
		redirect_uri: 'https://example.com/',
		scope: 'auth',
		secret: '1234abcd',
		state: 12345678,
	};
	const code = 'abcdefghi1234';
	const { _wp_nonce, client_id, from, redirect_uri, scope, secret, state } = queryObject;

	describe( 'success', () => {
		const mySitesPath = '/rest/v1.1/me/sites';
		useNock( ( nock ) => {
			nock( 'https://public-api.wordpress.com:443' )
				.persist()
				.get( '/rest/v1.1/jetpack-blogs/' + client_id + '/jetpack-login' )
				.query( {
					_wp_nonce,
					redirect_uri,
					scope,
					state,
					from,
				} )
				.reply( 200, { code }, { 'Content-Type': 'application/json' } );

			nock( 'https://public-api.wordpress.com:443' )
				.persist()
				.post( '/rest/v1.1/jetpack-blogs/' + client_id + '/authorize', {
					code,
					state,
					redirect_uri,
					secret,
					from,
				} )
				.reply(
					200,
					{ result: 'connected', plans_url: '/plans/example.com' },
					{ 'Content-Type': 'application/json' }
				);

			nock( 'https://public-api.wordpress.com:443' )
				.persist()
				.filteringPath( () => mySitesPath )
				.get( mySitesPath )
				.reply( 200, { ID: client_id }, { 'Content-Type': 'application/json' } );
		} );

		test( 'should dispatch authorize request action when thunk triggered', () => {
			const spy = vi.fn();
			const { authorize } = actions;

			authorize( queryObject )( spy );

			expect( spy ).toHaveBeenCalledWith( {
				type: JETPACK_CONNECT_AUTHORIZE,
				queryObject,
			} );
		} );

		test( 'should send the account confirmation when given', async () => {
			const spy = vi.fn();
			const post = vi.spyOn( wpcom.req, 'post' );
			const { authorize } = actions;

			await authorize( { ...queryObject, account_confirmed: true } )( spy );

			expect( post ).toHaveBeenCalledWith(
				'/jetpack-blogs/' + client_id + '/authorize',
				expect.objectContaining( { account_confirmed: true } )
			);
			post.mockRestore();
		} );

		test( 'should dispatch login complete action when request completes', async () => {
			const spy = vi.fn();
			const { authorize } = actions;

			await authorize( queryObject )( spy );
			expect( spy ).toHaveBeenCalledWith( {
				type: JETPACK_CONNECT_AUTHORIZE_LOGIN_COMPLETE,
				data: {
					code: 'abcdefghi1234',
				},
			} );
		} );

		test( 'should dispatch authorize receive action when request completes', async () => {
			const spy = vi.fn();
			const { authorize } = actions;

			await authorize( queryObject )( spy );
			expect( spy ).toHaveBeenCalledWith( {
				type: JETPACK_CONNECT_AUTHORIZE_RECEIVE,
				siteId: client_id,
				data: {
					result: 'connected',
					plans_url: '/plans/example.com',
				},
				error: null,
			} );
		} );

		test( 'should dispatch sites receive action when request completes', async () => {
			const spy = vi.fn();
			const { authorize } = actions;

			await authorize( queryObject )( spy );
			expect( spy ).toHaveBeenCalledWith( {
				type: SITE_RECEIVE,
				site: { ID: client_id },
			} );
		} );

		test( 'should dispatch authorize receive site list action when request completes', async () => {
			const spy = vi.fn();
			const { authorize } = actions;

			await authorize( queryObject )( spy );
			expect( spy ).toHaveBeenCalledWith( {
				type: JETPACK_CONNECT_AUTHORIZE_RECEIVE_SITE_LIST,
			} );
		} );
	} );

	describe( 'failure', () => {
		useNock( ( nock ) => {
			nock( 'https://public-api.wordpress.com:443' )
				.persist()
				.get( '/rest/v1.1/jetpack-blogs/' + client_id + '/jetpack-login' )
				.query( {
					_wp_nonce,
					redirect_uri,
					scope,
					state,
					from,
				} )
				.reply(
					400,
					{
						error: 'not_verified',
						message: 'Could not verify your request.',
					},
					{ 'Content-Type': 'application/json' }
				);
		} );

		test( 'should dispatch authorize receive action when request completes', async () => {
			const spy = vi.fn();
			const { authorize } = actions;

			await authorize( queryObject )( spy );
			expect( spy ).toHaveBeenCalledWith( {
				type: JETPACK_CONNECT_AUTHORIZE_RECEIVE,
				siteId: client_id,
				data: null,
				error: {
					error: 'not_verified',
					message: 'Could not verify your request.',
					status: 400,
				},
			} );
		} );
	} );
} );

describe( '#validateSSONonce()', () => {
	const siteId = '123456';
	const ssoNonce = '123456789';
	const blogDetails = {
		domain: 'example.wordpress.com',
		title: 'My BBQ Site',
		icon: {
			img: '',
			ico: '',
		},
		URL: 'https://example.wordpress.com',
		is_vip: false,
		admin_url: 'https://example.wordpress.com/wp-admin',
	};

	const sharedDetails = {
		ID: 0,
		login: 'bbquser',
		email: 'ieatbbq@example.wordpress.com',
		url: 'https://example.wordpress.com',
		first_name: 'Lou',
		last_name: 'Bucket',
		display_name: 'bestbbqtester',
		description: 'I like BBQ, a lot.',
		two_step_enabled: 0,
		external_user_id: 1,
	};

	describe( 'success', () => {
		useNock( ( nock ) => {
			nock( 'https://public-api.wordpress.com:443' )
				.persist()
				.post( '/rest/v1.1/jetpack-blogs/' + siteId + '/sso-validate', {
					sso_nonce: ssoNonce,
				} )
				.reply(
					200,
					{
						success: true,
						blog_details: blogDetails,
						shared_details: sharedDetails,
					},
					{ 'Content-Type': 'application/json' }
				);
		} );

		test( 'should dispatch validate action when thunk triggered', () => {
			const spy = vi.fn();
			const { validateSSONonce } = actions;

			validateSSONonce( siteId, ssoNonce )( spy );
			expect( spy ).toHaveBeenCalledWith( {
				siteId: siteId,
				type: JETPACK_CONNECT_SSO_VALIDATION_REQUEST,
			} );
		} );

		test( 'should dispatch receive action when request completes', async () => {
			const spy = vi.fn();
			const { validateSSONonce } = actions;

			await validateSSONonce( siteId, ssoNonce )( spy );
			expect( spy ).toHaveBeenCalledWith( {
				success: true,
				blogDetails: blogDetails,
				sharedDetails: sharedDetails,
				type: JETPACK_CONNECT_SSO_VALIDATION_SUCCESS,
			} );
		} );
	} );

	describe( 'failure', () => {
		useNock( ( nock ) => {
			nock( 'https://public-api.wordpress.com:443' )
				.persist()
				.post( '/rest/v1.1/jetpack-blogs/' + siteId + '/sso-validate', {
					sso_nonce: ssoNonce,
				} )
				.reply(
					400,
					{
						error: 'invalid_input',
						message: 'sso_nonce is a required parameter for this endpoint',
					},
					{ 'Content-Type': 'application/json' }
				);
		} );

		test( 'should dispatch receive action when request completes', async () => {
			const spy = vi.fn();
			const { validateSSONonce } = actions;

			await validateSSONonce( siteId, ssoNonce )( spy );
			expect( spy ).toHaveBeenCalledWith( {
				error: {
					error: 'invalid_input',
					message: 'sso_nonce is a required parameter for this endpoint',
					status: 400,
				},
				type: JETPACK_CONNECT_SSO_VALIDATION_ERROR,
			} );
		} );
	} );
} );

describe( 'SSO requests with a site ID from the URL', () => {
	let sentPaths;

	beforeEach( () => {
		sentPaths = new Set();
	} );

	useNock( ( nock ) => {
		nock( 'https://public-api.wordpress.com:443' )
			.persist()
			.post( ( uri ) => !! sentPaths.add( uri ) )
			.reply( 200, {} );
	} );

	test.each( [
		{ name: 'validateSSONonce', action: actions.validateSSONonce, endpoint: 'sso-validate' },
		{ name: 'authorizeSSO', action: actions.authorizeSSO, endpoint: 'sso-authorize' },
	] )( '$name keeps the site ID inside its path segment', async ( { action, endpoint } ) => {
		for ( const siteId of [ 'x\\..\\..\\other\\route?a=b&', 'x/../../other/route', '1?a=b&' ] ) {
			await action( siteId, 'nonce', 'https://example.com' )( vi.fn() );
		}

		expect( [ ...sentPaths ] ).toEqual( [ `/rest/v1.1/jetpack-blogs/1%3Fa%3Db%26/${ endpoint }` ] );
	} );
} );

describe( '#authorizeSSO()', () => {
	const siteId = '123456';
	const ssoNonce = '123456789';
	const ssoUrl = 'http://example.wordpress.com';

	describe( 'success', () => {
		useNock( ( nock ) => {
			nock( 'https://public-api.wordpress.com:443' )
				.persist()
				.post( '/rest/v1.1/jetpack-blogs/' + siteId + '/sso-authorize', {
					sso_nonce: ssoNonce,
				} )
				.reply( 200, { sso_url: ssoUrl }, { 'Content-Type': 'application/json' } );
		} );

		test( 'should dispatch validate action when thunk triggered', () => {
			const spy = vi.fn();
			const { authorizeSSO } = actions;

			authorizeSSO( siteId, ssoNonce, ssoUrl )( spy );
			expect( spy ).toHaveBeenCalledWith( {
				siteId: siteId,
				type: JETPACK_CONNECT_SSO_AUTHORIZE_REQUEST,
			} );
		} );

		test( 'should dispatch receive action when request completes', async () => {
			const spy = vi.fn();
			const { authorizeSSO } = actions;

			await authorizeSSO( siteId, ssoNonce, ssoUrl )( spy );
			expect( spy ).toHaveBeenCalledWith( {
				ssoUrl,
				siteUrl: ssoUrl,
				type: JETPACK_CONNECT_SSO_AUTHORIZE_SUCCESS,
			} );
		} );
	} );

	describe( 'failure', () => {
		useNock( ( nock ) => {
			nock( 'https://public-api.wordpress.com:443' )
				.persist()
				.post( '/rest/v1.1/jetpack-blogs/' + siteId + '/sso-authorize', {
					sso_nonce: ssoNonce,
				} )
				.reply( 400, {
					error: 'invalid_input',
					message: 'sso_nonce is a required parameter for this endpoint',
				} );
		} );

		test( 'should dispatch receive action when request completes', async () => {
			const spy = vi.fn();
			const { authorizeSSO } = actions;

			await authorizeSSO( siteId, ssoNonce, ssoUrl )( spy );
			expect( spy ).toHaveBeenLastCalledWith( {
				error: {
					error: 'invalid_input',
					message: 'sso_nonce is a required parameter for this endpoint',
					status: 400,
				},
				type: JETPACK_CONNECT_SSO_AUTHORIZE_ERROR,
			} );
		} );
	} );
} );

describe( '#createAccount()', () => {
	const { createAccount } = actions;

	beforeEach( vi.restoreAllMocks );

	test( 'should resolve with the username and bearer token', async () => {
		const userData = { username: 'happyuser', email: 'happy@example.com' };
		const data = { bearer_token: '1234 abcd' };
		vi.spyOn( wpcom.req, 'post' ).mockImplementation( () => Promise.resolve( data ) );

		await expect( createAccount( userData )( () => {} ) ).resolves.toEqual( {
			username: userData.username,
			bearerToken: data.bearer_token,
			createdAccount: true,
			email: userData.email,
		} );
	} );

	test( 'should reject with the error', async () => {
		const userData = { username: 'happyuser' };
		const error = { code: 'user_exists' };
		vi.spyOn( wpcom.req, 'post' ).mockImplementation( () => Promise.reject( error ) );

		await expect( createAccount( userData )( () => {} ) ).rejects.toBe( error );
	} );
} );

describe( '#createSocialAccount()', () => {
	const { createSocialAccount } = actions;

	beforeEach( vi.restoreAllMocks );

	test( 'should reject with the error', async () => {
		const error = {
			data: { email: 'email@example.com' },
			error: 'an_error_code',
			message: 'An error message',
		};
		vi.spyOn( wpcom.req, 'post' ).mockImplementation( () => Promise.reject( error ) );

		await expect( createSocialAccount()( () => {} ) ).rejects.toEqual( {
			code: error.error,
			data: error.data,
			message: error.message,
		} );
	} );

	test( 'should resolve with the username and bearer token', async () => {
		const bearerToken = 'foobar';
		const username = 'a_happy_user';
		vi.spyOn( wpcom.req, 'post' ).mockImplementation( () =>
			Promise.resolve( {
				bearer_token: bearerToken,
				username,
				created_account: false,
				email: 'happy@example.com',
			} )
		);

		await expect( createSocialAccount()( () => {} ) ).resolves.toEqual( {
			bearerToken,
			username,
			createdAccount: false,
			email: 'happy@example.com',
		} );
	} );
} );
