/**
 * @vitest-environment jsdom
 */
import { recordTracksEvent } from '@automattic/calypso-analytics';
import config from '@automattic/calypso-config';
import page from '@automattic/calypso-router';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { applyMiddleware, createStore } from 'redux';
import { thunk } from 'redux-thunk';
import { vi } from 'vitest';
import Login from 'calypso/blocks/login';
import { startPendingClaudeConnect } from 'calypso/blocks/login/utils/pending-claude-connect';
import {
	attemptProperties,
	getMcpOAuthQuery,
	getRecordedSteps,
} from 'calypso/login/magic-login/test/fixtures/mcp-oauth-query';
import {
	LOGIN_AUTH_ACCOUNT_TYPE_REQUEST_SUCCESS,
	LOGIN_EMAIL_SEND,
	MAGIC_LOGIN_REQUEST_LOGIN_EMAIL_ERROR,
	MAGIC_LOGIN_REQUEST_LOGIN_EMAIL_FETCH,
	MAGIC_LOGIN_REQUEST_LOGIN_EMAIL_SUCCESS,
	SOCIAL_CONNECT_ACCOUNT_LINKING_CANCEL,
} from 'calypso/state/action-types';
import loginReducer from 'calypso/state/login/reducer';
import initialReducer from 'calypso/state/reducer';
import routeReducer from 'calypso/state/route/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';

vi.mock( '@automattic/calypso-analytics', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	getTrackingPrefs: () => ( { buckets: { analytics: true } } ),
	recordTracksEvent: vi.fn(),
} ) );
vi.mock( '@automattic/calypso-router', () => ( { default: vi.fn() } ) );
vi.mock( 'calypso/blocks/login/utils/get-blackbox-session-id', () => ( {
	getBlackboxSessionId: vi.fn().mockResolvedValue( undefined ),
} ) );
vi.mock( 'calypso/blocks/login/blackbox-challenge' );
vi.mock( 'wpcom-proxy-request', () => ( { reloadProxy: vi.fn() } ) );

const mockReboot = vi.hoisted( () => vi.fn() );
vi.mock( 'calypso/state/login/actions/reboot-after-login', () => ( {
	rebootAfterLogin: ( _, nextUrl ) => () => mockReboot( nextUrl ),
} ) );

const TWO_FACTOR = {
	user_id: 7,
	two_step_id: '7',
	two_step_supported_auth_types: [ 'authenticator', 'push' ],
	two_step_nonce_authenticator: 'NONCE',
	two_step_nonce_push: 'NONCE',
	push_web_token: 'TOKEN',
};

const steps = () => getRecordedSteps( vi.mocked( recordTracksEvent ) );
const twoFactor = ( event ) => ( {
	step: 'two_factor',
	method: 'other',
	entry: 'unknown',
	path: 'unknown',
	...event,
} );

const linking = ( service ) => ( {
	socialAccountLink: { isLinking: true, email: 'user@example.com', authInfo: { service } },
} );
const CLAUDE_START = expect.stringContaining( 'social-oidc/claude/app-authorize' );

function renderLogin( { query = getMcpOAuthQuery(), login, ...props } = {} ) {
	const actions = [];
	const store = createStore(
		initialReducer.addReducer( [ 'login' ], loginReducer ).addReducer( [ 'route' ], routeReducer ),
		{ login, route: { path: { current: '/log-in' }, query: { current: query, initial: query } } },
		applyMiddleware( thunk, () => ( next ) => ( action ) => {
			actions.push( action );
			return next( action );
		} )
	);
	renderWithProvider( <Login locale="en" { ...props } />, { store } );
	return { store, actions };
}

describe( 'Login MCP OAuth steps', () => {
	const originalFetch = window.fetch;
	const originalScrollTo = window.scrollTo;

	// The second factor form loads on demand, which can outlast the wait for its field.
	beforeAll( async () => {
		config.disable( 'blackbox' );
		await import( 'calypso/blocks/login/two-factor-authentication/two-factor-content' );
	} );

	beforeEach( () => {
		vi.clearAllMocks();
		window.scrollTo = vi.fn();
		window.fetch = vi.fn( async ( url ) => ( {
			ok: true,
			json: async () => ( {
				success: true,
				data: url.includes( 'action=login-endpoint' )
					? { ...TWO_FACTOR, two_step_notification_sent: 'none' }
					: {},
			} ),
		} ) );
	} );

	afterEach( () => {
		window.sessionStorage.clear();
		window.fetch = originalFetch;
		window.scrollTo = originalScrollTo;
	} );

	test.each( [
		[ 'an MCP login', getMcpOAuthQuery, [ twoFactor( { result: 'required' } ) ] ],
		[ 'no other login', () => ( {} ), [] ],
	] )( 'records a required second factor for %s', async ( _, getQuery, expected ) => {
		renderLogin( { query: getQuery(), login: { authAccountType: 'regular' } } );
		await userEvent.type( screen.getByLabelText( /email address or username/i ), 'me' );
		await userEvent.type( screen.getByLabelText( /^password$/i ), 'secret{Enter}' );

		await waitFor( () => expect( page ).toHaveBeenCalledWith( '/log-in/authenticator' ) );
		expect( steps().filter( ( { step } ) => step === 'two_factor' ) ).toEqual( expected );
	} );

	test( 'records a submitted code and its success once', async () => {
		renderLogin( {
			login: { twoFactorAuth: { ...TWO_FACTOR, two_step_notification_sent: 'none' } },
			twoFactorAuthType: 'authenticator',
		} );
		await userEvent.type( await screen.findByRole( 'textbox' ), '123456{Enter}' );

		await waitFor( () => expect( mockReboot ).toHaveBeenCalledTimes( 1 ) );
		expect( steps() ).toEqual( [
			twoFactor( { result: 'started', entry: 'manual' } ),
			twoFactor( { result: 'success' } ),
		] );
	} );

	test.each( [
		[ 'an MCP login', getMcpOAuthQuery, 1 ],
		[ 'no other login', () => ( {} ), 0 ],
	] )( 'records the second trip to Claude for %s', async ( _, getQuery, count ) => {
		startPendingClaudeConnect();
		renderLogin( {
			query: getQuery(),
			login: { twoFactorAuth: { ...TWO_FACTOR, two_step_notification_sent: 'none' } },
			twoFactorAuthType: 'authenticator',
		} );
		await userEvent.type( await screen.findByRole( 'textbox' ), '123456{Enter}' );

		await waitFor( () =>
			expect( mockReboot ).toHaveBeenCalledExactlyOnceWith(
				expect.stringContaining( 'social-oidc/claude/app-authorize' )
			)
		);
		expect( steps().filter( ( { step } ) => step === 'provider_handoff' ) ).toEqual(
			Array( count ).fill( {
				step: 'provider_handoff',
				result: 'started',
				method: 'claude',
				entry: 'auto',
				path: 'linking',
			} )
		);
	} );

	test( 'records an approved push, which has no submission', async () => {
		renderLogin( {
			login: { twoFactorAuth: { ...TWO_FACTOR, two_step_notification_sent: 'push' } },
			twoFactorAuthType: 'push',
		} );

		await waitFor( () => expect( mockReboot ).toHaveBeenCalledTimes( 1 ) );
		expect( steps() ).toEqual( [ twoFactor( { result: 'success' } ) ] );
	} );

	test( 'records nothing when the factor is changed', async () => {
		window.fetch = vi.fn( () => new Promise( () => {} ) );
		renderLogin( {
			login: { twoFactorAuth: { ...TWO_FACTOR, two_step_notification_sent: 'push' } },
			twoFactorAuthType: 'push',
		} );
		await userEvent.click( await screen.findByRole( 'button', { name: /authenticator/i } ) );

		expect( page ).toHaveBeenCalledWith( '/log-in/authenticator' );
		expect( steps() ).toEqual( [] );
	} );

	describe( 'second factor while linking', () => {
		const factorSteps = () => steps().filter( ( { step } ) => step === 'two_factor' );
		const challenge = ( notification = 'none' ) => ( {
			twoFactorAuth: { ...TWO_FACTOR, two_step_notification_sent: notification },
		} );
		const contexts = [
			[ 'an ordinary login', () => {}, {}, 'unknown' ],
			[ 'a Google link', () => {}, linking( 'google' ), 'linking' ],
			[ 'a pending Claude connection', startPendingClaudeConnect, {}, 'linking' ],
		];

		test.each( contexts )( 'labels the challenge of %s', async ( _, prepare, login, path ) => {
			prepare();
			renderLogin( { login: { authAccountType: 'regular', ...login } } );
			// A link fills in the address, and typing another one cancels the link.
			if ( ! login.socialAccountLink ) {
				await userEvent.type( screen.getByLabelText( /email address or username/i ), 'me' );
			}
			await userEvent.type( screen.getByLabelText( /^password$/i ), 'secret{Enter}' );

			await waitFor( () => expect( page ).toHaveBeenCalledWith( '/log-in/authenticator' ) );
			expect( factorSteps() ).toEqual( [ twoFactor( { result: 'required', path } ) ] );
		} );

		test.each( [
			...contexts,
			[ 'a focused Claude link', () => {}, linking( 'claude' ), 'linking' ],
		] )( 'labels the code of %s and continues as before', async ( name, prepare, login, path ) => {
			prepare();
			renderLogin( {
				login: { ...challenge(), ...login },
				twoFactorAuthType: 'authenticator',
			} );
			await userEvent.type( await screen.findByRole( 'textbox' ), '123456{Enter}' );

			await waitFor( () => expect( factorSteps() ).toHaveLength( 2 ) );
			expect( factorSteps() ).toEqual( [
				twoFactor( { result: 'started', entry: 'manual', path } ),
				twoFactor( { result: 'success', path } ),
			] );
			const reboot = [ name.includes( 'Claude connection' ) ? CLAUDE_START : undefined ];
			expect( { pages: page.mock.calls, reboots: mockReboot.mock.calls } ).toEqual(
				login.socialAccountLink
					? { pages: [ [ '/log-in/social-connect' ] ], reboots: [] }
					: { pages: [], reboots: [ reboot ] }
			);
		} );

		test.each( contexts )( 'labels a rejected code of %s', async ( _, prepare, login, path ) => {
			const body = { data: { errors: [ { code: 'invalid_two_step_code', message: 'Wrong' } ] } };
			window.fetch = vi.fn( async () => ( {
				ok: false,
				status: 400,
				text: async () => JSON.stringify( body ),
			} ) );
			prepare();
			renderLogin( {
				login: { ...challenge(), ...login },
				twoFactorAuthType: 'authenticator',
			} );
			await userEvent.type( await screen.findByRole( 'textbox' ), '123456{Enter}' );

			await waitFor( () => expect( factorSteps() ).toHaveLength( 2 ) );
			expect( factorSteps() ).toEqual( [
				twoFactor( { result: 'started', entry: 'manual', path } ),
				twoFactor( { result: 'failure', reason: 'verification_failed', path } ),
			] );
			expect( mockReboot ).not.toHaveBeenCalled();
		} );

		test.each( contexts )(
			'labels an approved push of %s',
			async ( name, prepare, login, path ) => {
				prepare();
				renderLogin( { login: { ...challenge( 'push' ), ...login }, twoFactorAuthType: 'push' } );

				await waitFor( () => expect( mockReboot ).toHaveBeenCalledTimes( 1 ) );
				expect( factorSteps() ).toEqual( [ twoFactor( { result: 'success', path } ) ] );
				// An approval leaves without the connect step, as it did before.
				expect( page ).not.toHaveBeenCalled();
				expect( mockReboot ).toHaveBeenCalledWith(
					name.includes( 'Claude' ) ? CLAUDE_START : undefined
				);
			}
		);

		test( 'does not call a success linking after the link was cancelled', async () => {
			let answer;
			window.fetch = vi.fn( () => new Promise( ( resolve ) => ( answer = resolve ) ) );
			const { store } = renderLogin( {
				login: { ...challenge(), ...linking( 'google' ) },
				twoFactorAuthType: 'authenticator',
			} );
			await userEvent.type( await screen.findByRole( 'textbox' ), '123456{Enter}' );
			act( () => {
				store.dispatch( { type: SOCIAL_CONNECT_ACCOUNT_LINKING_CANCEL } );
			} );
			answer( { ok: true, json: async () => ( { success: true, data: {} } ) } );

			await waitFor( () => expect( mockReboot ).toHaveBeenCalledTimes( 1 ) );
			expect( factorSteps() ).toEqual( [
				twoFactor( { result: 'started', entry: 'manual', path: 'linking' } ),
				twoFactor( { result: 'success' } ),
			] );
		} );

		test( 'records nothing for a link outside MCP', async () => {
			renderLogin( {
				query: {},
				login: { ...challenge(), ...linking( 'google' ) },
				twoFactorAuthType: 'authenticator',
			} );
			await userEvent.type( await screen.findByRole( 'textbox' ), '123456{Enter}' );

			await waitFor( () => expect( page ).toHaveBeenCalledWith( '/log-in/social-connect' ) );
			expect( steps() ).toEqual( [] );
		} );
	} );

	const answerEmailRequest = ( store, answer ) => {
		// The send-login-email data layer isn't in this store. Separate renders, as when it answers.
		act( () => {
			store.dispatch( { type: MAGIC_LOGIN_REQUEST_LOGIN_EMAIL_FETCH } );
		} );
		act( () => {
			store.dispatch( answer );
		} );
	};
	const emailRequests = ( actions ) =>
		actions
			.filter( ( { type } ) => type === LOGIN_EMAIL_SEND )
			.map( ( { tokenType, mcpOAuth: { entry, path } } ) => ( { tokenType, entry, path } ) );
	const setPasswordless = ( store ) =>
		act( () => {
			store.dispatch( {
				type: LOGIN_AUTH_ACCOUNT_TYPE_REQUEST_SUCCESS,
				data: { type: 'passwordless' },
			} );
		} );

	test( 'keeps the linking path of a code for a pending Claude connection', async () => {
		startPendingClaudeConnect();
		const { store, actions } = renderLogin( { login: {} } );
		setPasswordless( store );
		answerEmailRequest( store, {
			type: MAGIC_LOGIN_REQUEST_LOGIN_EMAIL_SUCCESS,
			response: { public_token: 'public-token' },
		} );
		await userEvent.click( await screen.findByRole( 'button', { name: 'resend the email' } ) );
		expect( emailRequests( actions ) ).toEqual( [
			{ tokenType: 'code', entry: 'auto', path: 'linking' },
			{ tokenType: 'code', entry: 'manual', path: 'linking' },
		] );

		await userEvent.click( screen.getByLabelText( 'Verification code character 1 of 6' ) );
		await userEvent.keyboard( '123456' );
		await userEvent.click( screen.getByRole( 'button', { name: 'Verify code' } ) );
		await waitFor( () => expect( mockReboot ).toHaveBeenCalledTimes( 1 ) );
		const step = {
			step: 'email_verify',
			method: 'email_code',
			entry: 'unknown',
			path: 'linking',
		};
		expect( steps().filter( ( event ) => event.step === 'email_verify' ) ).toEqual( [
			{ ...step, result: 'required' },
			{ ...step, result: 'started' },
			{ ...step, result: 'success' },
		] );
	} );

	test( 'keeps the linking path of a link sent while proving an account', () => {
		const { store, actions } = renderLogin( {
			login: {
				socialAccountLink: {
					isLinking: true,
					email: 'user@example.com',
					authInfo: { service: 'google' },
				},
			},
		} );
		setPasswordless( store );

		expect( emailRequests( actions ) ).toEqual( [
			{ tokenType: 'link', entry: 'auto', path: 'linking' },
		] );
	} );

	test.each( [
		[ 'link', () => {}, undefined ],
		[ 'code', startPendingClaudeConnect, 'linking' ],
	] )( 'records a retry of a failed %s as manual', async ( tokenType, prepare, path ) => {
		prepare();
		const { store, actions } = renderLogin( { login: {} } );
		await userEvent.type( screen.getByLabelText( /email address or username/i ), 'me' );
		setPasswordless( store );
		answerEmailRequest( store, {
			type: MAGIC_LOGIN_REQUEST_LOGIN_EMAIL_ERROR,
			error: { code: 'fixture', message: 'Not sent' },
		} );
		await userEvent.click( screen.getByRole( 'button', { name: /^(Continue|Log in)$/ } ) );

		expect( emailRequests( actions ) ).toEqual( [
			{ tokenType, entry: 'auto', path },
			{ tokenType, entry: 'manual', path },
		] );
	} );

	test.each( [
		[
			'passes the attempt with',
			getMcpOAuthQuery,
			{ attempt: expect.objectContaining( attemptProperties ), entry: 'auto' },
		],
		[ 'leaves alone', () => ( {} ), undefined ],
	] )( '%s a link sent to an account without a password', ( _, getQuery, mcpOAuth ) => {
		const { store, actions } = renderLogin( { query: getQuery(), login: {} } );
		act( () => {
			store.dispatch( {
				type: LOGIN_AUTH_ACCOUNT_TYPE_REQUEST_SUCCESS,
				data: { type: 'passwordless' },
			} );
		} );

		const requests = actions.filter( ( { type } ) => type === LOGIN_EMAIL_SEND );
		expect( requests ).toHaveLength( 1 );
		expect( requests[ 0 ].mcpOAuth ).toEqual( mcpOAuth );
	} );
} );
