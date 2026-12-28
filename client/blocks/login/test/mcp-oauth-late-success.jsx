/**
 * @vitest-environment jsdom
 */
import { recordTracksEvent } from '@automattic/calypso-analytics';
import config from '@automattic/calypso-config';
import page from '@automattic/calypso-router';
import { browserLocation } from '@automattic/calypso-url';
import requestExternalAccess from '@automattic/request-external-access';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { applyMiddleware, createStore } from 'redux';
import { thunk } from 'redux-thunk';
import { vi } from 'vitest';
import Login from 'calypso/blocks/login';
import {
	clearPendingClaudeConnect,
	startPendingClaudeConnect,
} from 'calypso/blocks/login/utils/pending-claude-connect';
import { login as openLogin } from 'calypso/login/controller';
import HandleEmailedLinkForm from 'calypso/login/magic-login/handle-emailed-link-form';
import { captureMcpOAuthLogin } from 'calypso/login/mcp-oauth-context';
import {
	LOGIN_AUTH_ACCOUNT_TYPE_REQUEST_SUCCESS,
	MAGIC_LOGIN_REQUEST_LOGIN_EMAIL_FETCH,
	MAGIC_LOGIN_REQUEST_LOGIN_EMAIL_SUCCESS,
} from 'calypso/state/action-types';
import loginReducer from 'calypso/state/login/reducer';
import initialReducer from 'calypso/state/reducer';
import { setRoute } from 'calypso/state/route/actions';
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
vi.mock( 'calypso/components/data/document-head', () => ( { default: () => null } ) );
vi.mock( 'calypso/components/locale-suggestions', () => ( { default: () => null } ) );
vi.mock( 'calypso/lib/user/store', () => ( { clearStore: vi.fn(), getStoredUserId: () => null } ) );
vi.mock( 'wpcom-proxy-request', () => ( {
	default: vi.fn( async () => ( { nonce: 'fixture' } ) ),
	reloadProxy: vi.fn(),
} ) );
vi.mock( '@automattic/request-external-access', () => ( { default: vi.fn() } ) );
const mocks = vi.hoisted( () => ( { key: vi.fn(), connect: vi.fn() } ) );
vi.mock( 'calypso/state/login/actions/login-user-with-security-key', () => ( {
	loginUserWithSecurityKey: () => () => mocks.key(),
} ) );
vi.mock( 'calypso/lib/wp', () => ( {
	default: {
		req: { post: ( path ) => ( typeof path === 'string' ? mocks.connect() : undefined ) },
	},
} ) );
vi.mock( 'calypso/lib/webauthn', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	isWebAuthnSupported: () => true,
} ) );

const DESTINATION = 'https://public-api.wordpress.com/oauth2-1/authorize/?done=1';
const CHALLENGE = {
	user_id: 7,
	two_step_id: '7',
	two_step_supported_auth_types: [ 'authenticator' ],
	two_step_nonce_authenticator: 'NONCE',
	two_step_nonce_push: 'NONCE',
	push_web_token: 'TOKEN',
	two_step_notification_sent: 'none',
};
const linking = ( service ) => ( {
	socialAccountLink: {
		isLinking: true,
		email: 'user@example.com',
		authInfo: { service, access_token: 'fixture' },
	},
} );

// A login page of its own, as the routes capture it. Each call is a new page, even for one attempt.
function visit( id ) {
	const redirectTo =
		'https://public-api.wordpress.com/oauth2-1/authorize/?' +
		new URLSearchParams( {
			client_id: 'fixture',
			oauth2_1_funnel_attempt: id.repeat( 32 ),
			oauth2_1_funnel_signature: 'f'.repeat( 64 ),
			oauth2_1_funnel_integration: 'claude',
			oauth2_1_funnel_expires: String( Math.floor( Date.now() / 1000 ) + 600 ),
		} );
	const query = { redirect_to: redirectTo };
	captureMcpOAuthLogin( {
		query,
		querystring: new URLSearchParams( query ).toString(),
		params: {},
		pathname: '/log-in',
	} );
	return query;
}

// `a:two_factor.success`: which attempt a step went to matters as much as the step.
const steps = () =>
	vi
		.mocked( recordTracksEvent )
		.mock.calls.filter( ( [ name ] ) => name === 'calypso_mcp_oauth_login_step' )
		.map( ( [ , step ] ) => `${ step.attempt_id[ 0 ] }:${ step.step }.${ step.result }` );
const outcomes = () =>
	steps().filter( ( step ) =>
		/two_factor\.(required|success)|signed_in|provider_handoff/.test( step )
	);
const socialOutcomes = () => steps().filter( ( step ) => /social_login|signed_in/.test( step ) );
const exits = () => browserLocation.assign.mock.calls.map( ( [ url ] ) => url );

function stubGoogle( open ) {
	const initCodeClient = ( { callback } ) => ( {
		requestCode: () => open( () => callback( { code: 'fixture', state: 'fixture' } ) ),
	} );
	vi.stubGlobal( 'google', { accounts: { oauth2: { initCodeClient } } } );
}

let answer;
function hold( isHeld ) {
	window.fetch = vi.fn( ( url ) =>
		isHeld( url )
			? new Promise( ( resolve ) => {
					answer = ( data = {} ) =>
						act( async () =>
							resolve( { ok: true, json: async () => ( { success: true, data } ) } )
						);
				} )
			: Promise.resolve( {
					ok: true,
					json: async () => ( { success: true, data: { access_token: 'fixture' } } ),
				} )
	);
}

function start( element, { query, login = {} } ) {
	const store = createStore(
		initialReducer.addReducer( [ 'login' ], loginReducer ).addReducer( [ 'route' ], routeReducer ),
		{
			login: { redirectTo: { original: null, sanitized: DESTINATION }, ...login },
			route: { path: { current: '/log-in' }, query: { current: query, initial: query } },
		},
		applyMiddleware( thunk )
	);
	const view = renderWithProvider( element, { store } );
	const open = ( next ) =>
		act( () => {
			store.dispatch( setRoute( '/log-in', next ) );
		} );
	return { ...view, store, open };
}

// Opens the page that a login asked the router for, through the controller, as the router does.
async function follow( { store, unmount }, path = page.mock.lastCall[ 0 ] ) {
	const { pathname, search, searchParams } = new URL( path, 'https://wordpress.com' );
	const query = Object.fromEntries( searchParams );
	const step = pathname.split( '/' )[ 2 ];
	const params = step === 'social-connect' ? { flow: step } : { twoFactorAuthType: step };
	const context = { path, pathname, query, querystring: search.slice( 1 ), params, store };
	unmount();
	act( () => {
		store.dispatch( setRoute( pathname, query ) );
	} );
	await openLogin( context, () => {} );
	return { ...renderWithProvider( context.primary, { store } ), store };
}

const challenge = ( type, sent = 'none' ) => ( {
	element: <Login locale="en" twoFactorAuthType={ type } />,
	login: { twoFactorAuth: { ...CHALLENGE, two_step_notification_sent: sent } },
} );

// Each starts a login on the given page and stops with its last answer outstanding.
const logins = {
	code: async ( query, extra ) => {
		hold( ( url ) => url.includes( 'two-step-authentication-endpoint' ) );
		const { element, login } = challenge( 'authenticator' );
		const view = start( element, { query, login: { ...login, ...extra } } );
		await userEvent.type( await screen.findByRole( 'textbox' ), '123456{Enter}' );
		return view;
	},
	key: async ( query, extra ) => {
		mocks.key.mockReturnValue(
			new Promise( ( resolve ) => {
				answer = () => act( async () => resolve() );
			} )
		);
		const { element, login } = challenge( 'webauthn' );
		const view = start( element, { query, login: { ...login, ...extra } } );
		await vi.waitUntil( () => mocks.key.mock.calls.length );
		return view;
	},
	push: async ( query, extra ) => {
		hold( ( url ) => url.includes( 'two-step-authentication-endpoint' ) );
		const { element, login } = challenge( 'push', 'push' );
		const view = start( element, { query, login: { ...login, ...extra } } );
		await vi.waitUntil( () => window.fetch.mock.calls.length );
		return view;
	},
	password: async ( query, extra ) => {
		hold( ( url ) => url.includes( 'action=login-endpoint' ) );
		const view = start( <Login locale="en" />, {
			query,
			login: { authAccountType: 'regular', ...extra },
		} );
		await userEvent.type( screen.getByLabelText( /email address or username/i ), 'me' );
		await userEvent.type( screen.getByLabelText( /^password$/i ), 'secret{Enter}' );
		await vi.waitUntil( () => window.fetch.mock.calls.length );
		return view;
	},
	social: async ( query ) => {
		hold( ( url ) => url.includes( 'action=social-login-endpoint' ) );
		const view = start( <Login locale="en" socialService="github" />, {
			query: Object.assign( query, { service: 'github', code: 'fixture', state: 'fixture' } ),
		} );
		await vi.waitUntil( () =>
			window.fetch.mock.calls.some( ( [ url ] ) => url.includes( 'social-login-endpoint' ) )
		);
		return view;
	},
	emailCode: async ( query ) => {
		// Claude's "I already have an account" enters its code on the login page.
		startPendingClaudeConnect();
		hold( ( url ) => url.includes( 'action=magic-login' ) );
		const view = start( <Login locale="en" />, { query } );
		act( () => {
			view.store.dispatch( { type: MAGIC_LOGIN_REQUEST_LOGIN_EMAIL_FETCH } );
		} );
		act( () => {
			view.store.dispatch( {
				type: MAGIC_LOGIN_REQUEST_LOGIN_EMAIL_SUCCESS,
				response: { public_token: 'public-token' },
			} );
		} );
		await userEvent.click( await screen.findByLabelText( 'Verification code character 1 of 6' ) );
		await userEvent.keyboard( '123456' );
		await userEvent.click( screen.getByRole( 'button', { name: 'Verify code' } ) );
		return view;
	},
	proofCode: async ( query ) => {
		hold( ( url ) => url.includes( 'action=magic-login' ) );
		const view = start( <Login locale="en" />, { query, login: linking( 'claude' ) } );
		await userEvent.click( screen.getByRole( 'button', { name: 'Email me a code' } ) );
		act( () => {
			view.store.dispatch( {
				type: MAGIC_LOGIN_REQUEST_LOGIN_EMAIL_SUCCESS,
				response: { public_token: 'public-token' },
			} );
		} );
		await userEvent.click( await screen.findByLabelText( 'Verification code character 1 of 6' ) );
		await userEvent.keyboard( '123456' );
		await userEvent.click( screen.getByRole( 'button', { name: 'Verify code' } ) );
		return view;
	},
	emailLink: async ( query ) => {
		hold( ( url ) => url.includes( 'action=magic-login' ) );
		const view = start( <HandleEmailedLinkForm emailAddress="user@example.com" token="token" />, {
			query,
		} );
		await userEvent.click( screen.getByRole( 'button', { name: /Continue/ } ) );
		return view;
	},
	connect: async ( query ) => {
		mocks.connect.mockReturnValue(
			new Promise( ( resolve ) => {
				answer = () => act( async () => resolve( { redirect_to: DESTINATION } ) );
			} )
		);
		const view = start( <Login locale="en" socialConnect />, {
			query,
			login: linking( 'google' ),
		} );
		await userEvent.click( await screen.findByRole( 'button', { name: /Connect/ } ) );
		return view;
	},
};
const FACTORS = [ 'code', 'key', 'push' ];
// These end the login unless the account needs a second factor.
const FIRST = [ 'password', 'social', 'emailLink' ];

describe( 'MCP OAuth steps of a late success', () => {
	const originalFetch = window.fetch;
	const originalScrollTo = window.scrollTo;

	beforeAll( async () => {
		config.disable( 'blackbox' );
		config.enable( 'sign-in-with-claude' );
		await import( 'calypso/blocks/login/two-factor-authentication/two-factor-content' );
		await import( 'calypso/blocks/login/social-connect-prompt' );
	} );

	beforeEach( () => {
		vi.clearAllMocks();
		answer = null;
		window.scrollTo = vi.fn();
		vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
	} );

	afterEach( () => {
		window.sessionStorage.clear();
		window.localStorage.clear();
		window.fetch = originalFetch;
		window.scrollTo = originalScrollTo;
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	} );

	test.each( [ 'Google', 'Apple' ] )(
		'keeps a late %s popup separate from a second click on a different login',
		async ( provider ) => {
			const isEnabled = config.isEnabled;
			vi.spyOn( config, 'isEnabled' ).mockImplementation(
				( flag ) =>
					flag === 'sign-in-with-apple' ||
					( flag !== 'sign-in-with-apple/redirect' && isEnabled( flag ) )
			);
			const popups = [];
			stubGoogle( ( respond ) => popups.push( respond ) );
			vi.mocked( requestExternalAccess ).mockImplementation( ( url, callback ) =>
				popups.push( () => callback( { keyring_id: 1 } ) )
			);
			hold( () => false );
			const { open } = start( <Login locale="en" />, { query: visit( 'a' ) } );
			const click = () =>
				userEvent.click( screen.getByRole( 'button', { name: 'Continue with ' + provider } ) );
			await click();
			const next = visit( 'b' );
			open( next );
			await click();
			expect( popups ).toHaveLength( 2 );
			await act( async () => popups[ 0 ]() );
			expect( exits() ).toHaveLength( 1 );
			expect( steps() ).toContain( 'a:provider_return.returned' );
			expect( socialOutcomes() ).toEqual( [] );
			await act( async () => popups[ 1 ]() );
			expect( exits() ).toHaveLength( 2 );
			expect( socialOutcomes() ).toEqual( [ 'b:social_login.success', 'b:signed_in.success' ] );
			for ( const [ url, { body } ] of window.fetch.mock.calls ) {
				const payload = new URLSearchParams( body );
				const isLogin = url.includes( 'action=social-login-endpoint' );
				expect( payload.getAll( 'redirect_to' ) ).toEqual( isLogin ? [ next.redirect_to ] : [] );
				payload.delete( 'redirect_to' );
				expect( /attempt|integration|expires|mcp|[ab]{32}/i.test( payload.toString() ) ).toBe(
					false
				);
			}
		}
	);

	test.each( [ false, true ] )(
		'keeps the Google ownership prompt when the login changes before user_exists: %s',
		async ( switched ) => {
			stubGoogle( ( respond ) => respond() );
			const pending = Promise.withResolvers();
			window.fetch = vi.fn( async ( url ) =>
				url.includes( 'action=social-login-endpoint' )
					? pending.promise
					: { ok: true, json: async () => ( { success: true, data: { access_token: 'fixture' } } ) }
			);
			const { open, store } = start( <Login locale="en" />, { query: visit( 'a' ) } );
			await userEvent.click( screen.getByRole( 'button', { name: 'Continue with Google' } ) );
			expect( window.fetch.mock.calls[ 1 ][ 0 ] ).toContain( 'action=social-login-endpoint' );
			if ( switched ) {
				open( visit( 'b' ) );
			}
			await act( async () =>
				pending.resolve( {
					ok: false,
					status: 400,
					text: async () =>
						JSON.stringify( {
							data: { email: 'user@example.test', errors: [ { code: 'user_exists' } ] },
						} ),
				} )
			);
			expect( screen.getByText( /isn’t connected to Google yet/ ) ).toBeVisible();
			act( () =>
				store.dispatch( {
					type: LOGIN_AUTH_ACCOUNT_TYPE_REQUEST_SUCCESS,
					data: { type: 'regular' },
				} )
			);
			expect( screen.getByLabelText( /^Password$/ ) ).toBeVisible();
			expect( steps().filter( ( step ) => step.startsWith( 'b:' ) ) ).toEqual(
				switched ? [ 'b:login_visible.shown' ] : []
			);
			expect(
				steps().filter( ( step ) => /ownership_proof|password.required/.test( step ) )
			).toEqual( switched ? [] : [ 'a:ownership_proof.required', 'a:password.required' ] );
		}
	);

	test( 'keeps a late GitHub exchange separate from a new GitHub click', async () => {
		hold( ( url ) => url.includes( 'action=exchange-social-auth-code' ) );
		const { open } = start( <Login locale="en" socialService="github" />, {
			query: Object.assign( visit( 'a' ), {
				service: 'github',
				code: 'fixture',
				state: 'fixture',
			} ),
		} );
		await vi.waitUntil( () => answer );
		open( visit( 'b' ) );
		await userEvent.click( screen.getByRole( 'button', { name: 'Continue with GitHub' } ) );
		await answer( { access_token: 'fixture' } );
		expect( exits() ).toHaveLength( 2 );
		expect( steps() ).toContain( 'a:exchange.success' );
		expect( socialOutcomes() ).toEqual( [] );
	} );

	test.each( FACTORS )( 'records a %s on the login that is still open', async ( kind ) => {
		await logins[ kind ]( visit( 'a' ) );
		await answer();
		expect( outcomes() ).toEqual( [ 'a:two_factor.success', 'a:signed_in.success' ] );
		expect( exits() ).toEqual( [ DESTINATION ] );
	} );

	// Changing factor, for one, opens a new page of the same login.
	test.each( [ ...FACTORS, ...FIRST, 'connect' ] )(
		'still records a %s after moving to another page of the same login',
		async ( kind ) => {
			const { open } = await logins[ kind ]( visit( 'a' ) );
			open( visit( 'a' ) );
			await answer( { redirect_to: DESTINATION } );
			expect( outcomes().at( -1 ) ).toBe( 'a:signed_in.success' );
			expect( exits() ).toHaveLength( 1 );
		}
	);

	describe.each( [
		[ 'another MCP login', () => visit( 'b' ) ],
		[ 'a login outside MCP', () => ( {} ) ],
	] )( 'after opening %s', ( _, next ) => {
		test.each( [ ...FACTORS, ...FIRST, 'connect' ] )(
			'finishes a %s without a step for it',
			async ( kind ) => {
				const { open } = await logins[ kind ]( visit( 'a' ) );
				open( next() );
				await answer( { redirect_to: DESTINATION } );
				expect( outcomes() ).toEqual( [] );
				expect( exits() ).toHaveLength( 1 );
			}
		);

		test.each( FIRST )( 'asks a late %s for its second factor without a step', async ( kind ) => {
			const { open } = await logins[ kind ]( visit( 'a' ) );
			open( next() );
			await answer( CHALLENGE );
			expect( outcomes() ).toEqual( [] );
			expect( page ).toHaveBeenCalledWith( expect.stringContaining( '/log-in/' ) );
			expect( exits() ).toEqual( [] );
		} );

		test( 'asks a late proof code for its second factor without a step', async () => {
			const { open } = await logins.proofCode( visit( 'a' ) );
			open( next() );
			await answer( CHALLENGE );
			expect( outcomes() ).toEqual( [] );
			expect( page ).toHaveBeenCalledWith( '/log-in/authenticator' );
		} );
	} );

	test.each( [ ...FACTORS, 'password', 'emailLink', 'connect' ] )(
		'does not credit a %s that began outside MCP',
		async ( kind ) => {
			const { open } = await logins[ kind ]( {} );
			open( visit( 'b' ) );
			await answer( { redirect_to: DESTINATION } );
			expect( outcomes() ).toEqual( [] );
			expect( exits() ).toHaveLength( 1 );
		}
	);

	test.each( [
		...FACTORS.map( ( kind ) => [ kind, 'the same login', 'a' ] ),
		...FACTORS.map( ( kind ) => [ kind, 'another login', 'b' ] ),
	] )( 'finishes a %s after its page is gone, with %s open', async ( kind, _, id ) => {
		const { open, unmount } = await logins[ kind ]( visit( 'a' ) );
		unmount();
		open( visit( id ) );
		await answer();
		expect( outcomes() ).toEqual( [] );
		expect( exits() ).toEqual( [ DESTINATION ] );
	} );

	describe( 'with Claude still to connect', () => {
		const claude = expect.stringContaining( 'social-oidc/claude/app-authorize' );

		test.each( [ ...FACTORS, 'password', 'emailCode' ] )(
			'sends a late %s on to Claude without crediting the open login',
			async ( kind ) => {
				startPendingClaudeConnect();
				const { open } = await logins[ kind ]( visit( 'a' ) );
				open( visit( 'b' ) );
				await answer();
				expect( outcomes() ).toEqual( [] );
				expect( exits() ).toEqual( [ claude ] );
			}
		);

		test.each( FACTORS )( 'records a %s and the departure in order', async ( kind ) => {
			startPendingClaudeConnect();
			await logins[ kind ]( visit( 'a' ) );
			await answer();
			expect( outcomes() ).toEqual( [ 'a:two_factor.success', 'a:provider_handoff.started' ] );
			expect( exits() ).toEqual( [ claude ] );
		} );

		test.each( FACTORS )( 'does not call a %s linking once Claude is dropped', async ( kind ) => {
			startPendingClaudeConnect();
			await logins[ kind ]( visit( 'a' ) );
			clearPendingClaudeConnect();
			await answer();
			expect( outcomes() ).toEqual( [ 'a:two_factor.success', 'a:signed_in.success' ] );
			const success = recordTracksEvent.mock.calls.find(
				( [ , step ] ) => step?.step === 'two_factor' && step.result === 'success'
			);
			expect( success[ 1 ].path ).toBe( 'unknown' );
			expect( exits() ).toEqual( [ DESTINATION ] );
		} );
	} );

	// The next page has no address of its own to say which login it belongs to.
	describe( 'on the page that follows', () => {
		const PUSH = { ...CHALLENGE, two_step_notification_sent: 'push' };
		const holdFactor = () => hold( ( url ) => url.includes( 'two-step-authentication-endpoint' ) );
		const holdConnect = () =>
			mocks.connect.mockReturnValue(
				new Promise( ( resolve ) => {
					answer = () => act( async () => resolve( { redirect_to: DESTINATION } ) );
				} )
			);
		const approvePush = async ( view, path ) => {
			holdFactor();
			const next = await follow( view, path );
			await vi.waitUntil( () => window.fetch.mock.calls.length );
			await answer();
			return next;
		};

		test.each( FIRST )( 'keeps the attempt of a %s through its push', async ( kind ) => {
			const view = await logins[ kind ]( visit( 'a' ) );
			await answer( PUSH );
			await approvePush( view );
			expect( outcomes() ).toEqual( [
				'a:two_factor.required',
				'a:two_factor.success',
				'a:signed_in.success',
			] );
			expect( exits() ).toHaveLength( 1 );
		} );

		test.each( [ ...FIRST, 'proofCode' ] )(
			'does not credit the open login with the push of a late %s',
			async ( kind ) => {
				const view = await logins[ kind ]( visit( 'a' ) );
				view.open( visit( 'b' ) );
				await answer( PUSH );
				await approvePush( view );
				expect( outcomes() ).toEqual( [] );
				expect( exits() ).toHaveLength( 1 );
			}
		);

		test( 'does not credit it with the push of a login outside MCP', async () => {
			const view = await logins.password( {} );
			view.open( visit( 'b' ) );
			await answer( PUSH );
			await approvePush( view );
			expect( outcomes() ).toEqual( [] );
			expect( exits() ).toHaveLength( 1 );
		} );

		test( 'does not credit it with the second trip to Claude of a late code', async () => {
			const view = await logins.emailCode( visit( 'a' ) );
			view.open( visit( 'b' ) );
			await answer( PUSH );
			await approvePush( view );
			expect( outcomes() ).toEqual( [] );
			expect( exits() ).toEqual( [ expect.stringContaining( 'claude/app-authorize' ) ] );
		} );

		test( 'keeps a late login apart when its factor is changed', async () => {
			const view = await logins.password( visit( 'a' ) );
			view.open( visit( 'b' ) );
			await answer( CHALLENGE );
			const next = await follow( view );
			next.store.dispatch( {
				type: 'LOGIN_REQUEST_SUCCESS',
				data: PUSH,
			} );
			await approvePush( next, '/log-in/push' );
			expect( outcomes() ).toEqual( [] );
			expect( exits() ).toHaveLength( 1 );
		} );

		test( 'keeps the attempt when its factor is changed', async () => {
			const view = await logins.password( visit( 'a' ) );
			await answer( PUSH );
			const next = await follow( view, '/log-in/authenticator' );
			await approvePush( next, '/log-in/push' );
			expect( outcomes() ).toEqual( [
				'a:two_factor.required',
				'a:two_factor.success',
				'a:signed_in.success',
			] );
		} );

		test( 'does not credit the open login after going back to an old challenge', async () => {
			const view = await logins.password( visit( 'a' ) );
			await answer( PUSH );
			const next = await follow( view, '/log-in/authenticator' );
			next.store.dispatch( setRoute( '/log-in', visit( 'b' ) ) );
			await approvePush( next, '/log-in/push' );
			expect( outcomes() ).toEqual( [ 'a:two_factor.required' ] );
			expect( exits() ).toHaveLength( 1 );
		} );

		test( 'still credits the open login with its own challenge afterwards', async () => {
			const view = await logins.password( visit( 'a' ) );
			view.open( visit( 'b' ) );
			await answer( PUSH );
			const next = await follow( view );
			next.unmount();
			const own = await logins.password( visit( 'b' ) );
			await answer( PUSH );
			await approvePush( own );
			expect( outcomes() ).toEqual( [
				'b:two_factor.required',
				'b:two_factor.success',
				'b:signed_in.success',
			] );
		} );

		const connect = async ( view, service ) => {
			holdConnect();
			const count = steps().length;
			await follow( view );
			if ( service === 'google' ) {
				await userEvent.click( await screen.findByRole( 'button', { name: /Connect/ } ) );
			}
			await vi.waitUntil( () => mocks.connect.mock.calls.length );
			await answer();
			return steps().slice( count );
		};

		test.each( [ 'claude', 'google' ] )(
			'keeps the attempt of a code through connecting %s',
			async ( service ) => {
				const view = await logins.code( visit( 'a' ), linking( service ) );
				await answer();
				expect( await connect( view, service ) ).toEqual( [
					...( service === 'google' ? [ 'a:link_choice.shown', 'a:link_choice.selected' ] : [] ),
					'a:link.started',
					'a:link.success',
					'a:signed_in.success',
				] );
				expect( exits() ).toEqual( [ DESTINATION ] );
			}
		);

		test.each( [
			[ 'code', 'claude', () => visit( 'a' ) ],
			[ 'code', 'google', () => visit( 'a' ) ],
			[ 'proofCode', 'claude', () => visit( 'a' ) ],
			[ 'code outside MCP', 'claude', () => ( {} ) ],
		] )(
			'does not credit the open login when a late %s connects %s',
			async ( name, service, query ) => {
				const kind = name.split( ' ' )[ 0 ];
				const view = await logins[ kind ]( query(), linking( service ) );
				view.open( visit( 'b' ) );
				await answer( { redirect_to: DESTINATION } );
				expect( await connect( view, service ) ).toEqual( [] );
				expect( exits() ).toEqual( [ DESTINATION ] );
			}
		);
	} );
} );
