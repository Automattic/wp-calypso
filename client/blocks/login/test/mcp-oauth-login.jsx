/**
 * @vitest-environment jsdom
 */
import { getTrackingPrefs, recordTracksEvent } from '@automattic/calypso-analytics';
import config from '@automattic/calypso-config';
import page from '@automattic/calypso-router';
import { browserLocation } from '@automattic/calypso-url';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { translate } from 'i18n-calypso';
import { applyMiddleware, combineReducers, createStore } from 'redux';
import { thunk } from 'redux-thunk';
import { vi } from 'vitest';
import { AppleLoginButton } from 'calypso/components/social-buttons/apple';
import { exchangeSocialAuthCode } from 'calypso/components/social-buttons/exchange-social-auth-code';
import { readMcpOAuthHandoff, saveMcpOAuthHandoff } from 'calypso/lib/login/mcp-oauth-attempt';
import { createSocialAccountAndRecord } from 'calypso/lib/signup/social-account';
import {
	getConnectorRequest,
	saveChatGPTConnectorRedirect,
} from 'calypso/login/chatgpt-connector/storage';
import { login } from 'calypso/login/controller';
import {
	attemptProperties,
	getMcpOAuthQuery,
	getRecordedSteps,
} from 'calypso/login/magic-login/test/fixtures/mcp-oauth-query';
import { captureMcpOAuthLogin, getMcpOAuthLoginAttempt } from 'calypso/login/mcp-oauth-context';
import {
	LOGIN_AUTH_ACCOUNT_TYPE_REQUEST_SUCCESS,
	SOCIAL_LOGIN_REQUEST,
	SOCIAL_LOGIN_REQUEST_FAILURE,
} from 'calypso/state/action-types';
import { sendEmailLogin } from 'calypso/state/auth/actions';
import { connectSocialUser } from 'calypso/state/login/actions';
import loginReducer from 'calypso/state/login/reducer';
import initialReducer from 'calypso/state/reducer';
import { setRoute } from 'calypso/state/route/actions';
import routeReducer from 'calypso/state/route/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import ConnectedLoginForm, { LoginForm } from '../login-form';
import SocialLoginForm from '../social';
import SocialConnectPrompt from '../social-connect-prompt';
import { resetClaudeConnectorAutoStart } from '../utils/claude-connector';

vi.mock( '@automattic/calypso-analytics', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	getTrackingPrefs: vi.fn(),
	recordTracksEvent: vi.fn(),
} ) );
vi.mock( '@automattic/calypso-router' );
vi.mock( 'calypso/blocks/login/use-blackbox-protection', () => ( {
	useBlackboxProtection: () => ( { getSessionId: async () => undefined } ),
} ) );
vi.mock( 'calypso/components/social-buttons/exchange-social-auth-code', () => ( {
	exchangeSocialAuthCode: vi.fn(),
} ) );
vi.mock( 'calypso/lib/signup/social-account', () => ( { createSocialAccountAndRecord: vi.fn() } ) );
vi.mock( 'calypso/signup/wpcom-login-form', () => ( { default: () => null } ) );
vi.mock( 'calypso/state/auth/actions', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	sendEmailLogin: vi.fn( () => ( { type: 'TEST_SEND_EMAIL' } ) ),
} ) );
vi.mock( 'calypso/state/login/actions', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	connectSocialUser: vi.fn(),
} ) );
vi.mock( '../social', () => ( { default: vi.fn( () => null ) } ) );

const reducers = { login: loginReducer, route: routeReducer };
const social = () => vi.mocked( SocialLoginForm ).mock.lastCall[ 0 ];
const steps = () => getRecordedSteps( recordTracksEvent );
const sequence = () => steps().map( ( { step, result } ) => step + '.' + result );

async function useRealSocialButtons() {
	const { default: Buttons } = await vi.importActual( '../social' );
	vi.mocked( SocialLoginForm ).mockImplementation( ( props ) => <Buttons { ...props } /> );
}

function renderLogin( overrides = {} ) {
	const query = overrides.currentQuery ?? getMcpOAuthQuery();
	const props = {
		currentQuery: query,
		initialQuery: query,
		currentRoute: '/log-in',
		disableAutoFocus: true,
		isSocialFirst: true,
		blackbox: {},
		translate,
		recordTracksEvent: vi.fn(),
		formUpdate: vi.fn(),
		loginSocialUser: vi.fn().mockResolvedValue( undefined ),
		loginUser: vi.fn().mockResolvedValue( undefined ),
		getAuthAccountType: vi.fn(),
		createSocialUserFailed: vi.fn(),
		onSuccess: vi.fn(),
		...overrides,
	};
	const view = renderWithProvider( <LoginForm { ...props } />, {
		reducers,
		initialState: { route: { query: { current: query, initial: props.initialQuery } } },
	} );
	return {
		...view,
		props,
		update: ( changes = {} ) => view.rerender( <LoginForm { ...props } { ...changes } /> ),
	};
}

function providerReturn( service, overrides = {}, response = { code: 'fixture' } ) {
	const pathname = '/log-in/' + service + '/callback';
	const query = { service, ...response, state: 'fixture' };
	sessionStorage.setItem( 'login_redirect_to', getMcpOAuthQuery().redirect_to );
	saveMcpOAuthHandoff( getMcpOAuthLoginAttempt( getMcpOAuthQuery() ), service );
	captureMcpOAuthLogin( {
		query,
		querystring: new URLSearchParams( query ).toString(),
		params: { socialService: service },
		pathname,
		store: { getState: () => ( { route: { query: { initial: query } } } ) },
	} );
	return renderLogin( {
		socialService: service,
		currentRoute: pathname,
		currentQuery: query,
		...overrides,
	} );
}

async function openSignup( service ) {
	const view = providerReturn( service, {
		loginSocialUser: vi.fn().mockRejectedValue( { code: 'unknown_user' } ),
		onChatGPTSignupLogin: vi.fn(),
	} );
	await act( async () => social().handleLogin( { service, access_token: 'fixture' } ) );
	return view;
}

const proof = {
	socialAccountIsLinking: true,
	socialAccountLinkService: 'chatgpt',
	socialAccountLinkEmail: 'fixture@example.test',
	accountType: 'regular',
	hasAccountTypeLoaded: true,
};

function connectPrompt( service ) {
	const onSuccess = vi.fn();
	const query = getMcpOAuthQuery();
	const socialAccountLink = { isLinking: true, authInfo: { service, access_token: 'fixture' } };
	renderWithProvider( <SocialConnectPrompt onSuccess={ onSuccess } />, {
		reactStrictMode: true,
		reducers,
		initialState: { login: { socialAccountLink }, route: { query: { current: query } } },
	} );
	return onSuccess;
}

beforeEach( () => {
	const isEnabled = config.isEnabled;
	vi.spyOn( config, 'isEnabled' ).mockImplementation(
		( flag ) =>
			[
				'sign-in-with-claude',
				'sign-in-with-chatgpt',
				'signup/social',
				'sign-in-with-apple',
				'sign-in-with-apple/redirect',
			].includes( flag ) || isEnabled( flag )
	);
	vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
	vi.spyOn( browserLocation, 'replace' ).mockImplementation( () => {} );
	vi.mocked( getTrackingPrefs ).mockReturnValue( { buckets: { analytics: true } } );
} );

afterEach( () => {
	resetClaudeConnectorAutoStart();
	vi.mocked( SocialLoginForm ).mockReset();
	vi.restoreAllMocks();
	vi.clearAllMocks();
	window.sessionStorage.clear();
} );

describe( 'MCP redirect buttons in the login form', () => {
	it.each( [ 'success', 'failure' ] )(
		'keeps the verified Apple return through login %s',
		async ( result ) => {
			await useRealSocialButtons();
			vi.spyOn( AppleLoginButton.prototype, 'loadAppleClient' ).mockResolvedValue( null );
			const path = '/log-in/apple/callback';
			const store = createStore( combineReducers( reducers ) );
			store.dispatch( setRoute( path ) );
			const initial = store.getState().route.query.initial;
			const hash = {
				client_id: config( 'apple_oauth_client_id' ),
				state: 'fixture',
				id_token: 'fixture',
			};
			sessionStorage.setItem( 'login_redirect_to', getMcpOAuthQuery().redirect_to );
			saveMcpOAuthHandoff( getMcpOAuthLoginAttempt( getMcpOAuthQuery() ), 'apple' );
			sessionStorage.setItem( 'siwa_state', hash.state );
			await login( { path, query: initial, hash }, vi.fn() );
			expect( page.replace ).toHaveBeenCalledWith( path, hash );
			const query = { null: '' };
			store.dispatch( setRoute( path, query ) );
			expect( store.getState().route.query.current ).not.toBe( initial );
			const context = {
				path,
				pathname: path,
				query,
				querystring: 'null',
				params: { socialService: 'apple' },
				state: vi.mocked( page.replace ).mock.lastCall[ 1 ],
				store,
			};
			await login( context, vi.fn() );
			expect( sessionStorage.getItem( 'siwa_state' ) ).toBe( hash.state );
			const pending = Promise.withResolvers();
			const { props } = renderLogin( {
				initialQuery: initial,
				currentQuery: query,
				currentRoute: path,
				socialService: 'apple',
				socialServiceResponse: context.primary.props.socialServiceResponse,
				allowedSocialServices: [ 'apple' ],
				loginSocialUser: vi.fn( () => pending.promise ),
			} );
			expect( sessionStorage.getItem( 'siwa_state' ) ).toBeNull();
			expect( props.loginSocialUser ).toHaveBeenCalledOnce();
			await act( async () => {
				if ( result === 'success' ) {
					pending.resolve();
				} else {
					pending.reject( { code: 'fixture' } );
				}
			} );
			expect( props.onSuccess ).toHaveBeenCalledTimes( result === 'success' ? 1 : 0 );
			expect( sequence() ).toEqual( [
				'provider_return.returned',
				'login_visible.shown',
				'social_login.' + result,
			] );
			expect( steps().at( -1 ) ).toMatchObject( { method: 'apple' } );
		}
	);

	it.each( [ 'success', 'unknown_user' ] )(
		'counts the visible GitHub callback once on %s',
		async ( result ) => {
			await useRealSocialButtons();
			vi.mocked( exchangeSocialAuthCode ).mockResolvedValueOnce( { service: 'github' } );
			const loginSocialUser =
				result === 'success'
					? vi.fn().mockResolvedValue()
					: vi.fn().mockRejectedValue( { code: result } );
			const { props } = providerReturn( 'github', {
				allowedSocialServices: [ 'github' ],
				loginSocialUser,
			} );
			expect( screen.getByLabelText( /username/i ) ).toBeVisible();
			const settled = result === 'success' ? props.onSuccess : props.createSocialUserFailed;
			await waitFor( () => expect( settled ).toHaveBeenCalledOnce() );
			expect( loginSocialUser ).toHaveBeenCalledOnce();
			expect( sequence() ).toEqual( [
				'login_visible.shown',
				'provider_return.returned',
				'exchange.success',
				result === 'success' ? 'social_login.success' : 'social_login.failure',
			] );
			expect( steps().at( -1 ).reason ).toBe( result === 'unknown_user' ? 'other' : undefined );
		}
	);

	it( 'keeps the real GitHub form visible on denial without inventing a social login', async () => {
		await useRealSocialButtons();
		const { props } = providerReturn(
			'github',
			{ allowedSocialServices: [ 'github' ] },
			{ error: 'access_denied' }
		);
		expect( screen.getByLabelText( /username/i ) ).toBeVisible();
		expect( sequence() ).toEqual( [ 'login_visible.shown', 'provider_return.failure' ] );
		expect( exchangeSocialAuthCode ).not.toHaveBeenCalled();
		expect( props.loginSocialUser ).not.toHaveBeenCalled();
	} );
} );

describe( 'MCP connector signup', () => {
	it.each( [ 'chatgpt', 'claude' ] )(
		'waits for an explicit %s choice before creation',
		async ( service ) => {
			const pending = Promise.withResolvers();
			vi.mocked( createSocialAccountAndRecord ).mockReturnValueOnce( pending.promise );
			const { update, props } = await openSignup( service );
			update();
			expect( sequence() ).toEqual( [ 'signup_prompt.shown' ] );
			expect( steps()[ 0 ] ).toMatchObject( { method: service, path: 'unknown' } );
			expect( createSocialAccountAndRecord ).not.toHaveBeenCalled();
			const name = service === 'chatgpt' ? 'Continue' : 'Create an account';
			const button = screen.getByRole( 'button', { name } );
			fireEvent.click( button );
			fireEvent.click( button );
			expect( button ).toBeDisabled();
			expect( createSocialAccountAndRecord ).toHaveBeenCalledOnce();
			expect( sequence() ).toEqual( [
				'signup_prompt.shown',
				'signup_choice.selected',
				'account_create.started',
			] );
			await act( async () =>
				pending.resolve( {
					username: 'fixture',
					bearerToken: 'fixture',
					response: { created_account: true },
				} )
			);
			expect( steps().at( -1 ) ).toEqual( {
				step: 'account_create',
				result: 'success',
				path: 'new',
				entry: 'manual',
				method: service,
			} );
			expect( steps() ).toHaveLength( 4 );
			expect( props.onSuccess ).not.toHaveBeenCalled();
			expect( props.onChatGPTSignupLogin ).toHaveBeenCalledTimes( service === 'chatgpt' ? 1 : 0 );
		}
	);

	it.each( [ 'chatgpt', 'claude' ] )(
		'records a %s creation failure without private details',
		async ( service ) => {
			vi.mocked( createSocialAccountAndRecord ).mockRejectedValueOnce( new Error( 'fixture' ) );
			await openSignup( service );
			const name = service === 'chatgpt' ? 'Continue' : 'Create an account';
			await userEvent.click( screen.getByRole( 'button', { name } ) );
			expect( steps()[ 3 ] ).toMatchObject( {
				step: 'account_create',
				result: 'failure',
				method: service,
				reason: 'creation_failed',
			} );
			expect( sequence().slice( 4 ) ).toEqual(
				service === 'chatgpt' ? [ 'login_visible.shown' ] : []
			);
			expect( JSON.stringify( steps() ) ).not.toContain( 'fixture' );
		}
	);

	it( 'distinguishes an existing account response from a creation', async () => {
		vi.mocked( createSocialAccountAndRecord ).mockResolvedValueOnce( {
			username: 'fixture',
			bearerToken: 'fixture',
			response: { created_account: false },
		} );
		await openSignup( 'chatgpt' );
		await userEvent.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		expect( steps().at( -1 ) ).toMatchObject( {
			step: 'account_create',
			result: 'switch',
			path: 'existing',
		} );
		expect( sequence() ).not.toContain( 'account_create.success' );
	} );

	it( 'records the Claude existing-account choice without claiming a second provider handoff', async () => {
		await openSignup( 'claude' );
		await userEvent.click( screen.getByRole( 'button', { name: 'I already have an account' } ) );
		expect( sequence() ).toEqual( [ 'signup_prompt.shown', 'signup_choice.switch' ] );
		expect( createSocialAccountAndRecord ).not.toHaveBeenCalled();
		expect( browserLocation.assign ).toHaveBeenCalledOnce();
	} );
} );

describe( 'MCP ownership proof and linking', () => {
	it( 'waits for the account lookup and skips a passwordless proof', () => {
		const { update } = renderLogin( {
			...proof,
			socialAccountLinkService: 'google',
			accountType: null,
			hasAccountTypeLoaded: false,
		} );
		expect( sequence() ).toEqual( [ 'ownership_proof.required', 'login_visible.shown' ] );
		update( { accountType: 'passwordless', hasAccountTypeLoaded: true } );
		expect( sequence() ).not.toContain( 'password.required' );
	} );

	it.each( [
		[ 'passwordless', [ 'existing' ] ],
		[ 'regular', [ 'existing', 'linking' ] ],
	] )( 'waits for the linked account’s own lookup when it is %s', async ( type, expected ) => {
		const query = getMcpOAuthQuery();
		const store = createStore(
			initialReducer
				.addReducer( [ 'login' ], loginReducer )
				.addReducer( [ 'route' ], routeReducer ),
			{
				login: { authAccountType: 'regular' },
				route: { query: { current: query, initial: query } },
			},
			applyMiddleware( thunk )
		);
		renderWithProvider( <ConnectedLoginForm userEmail="first@example.test" disableAutoFocus />, {
			store,
		} );
		const passwordPaths = () =>
			steps()
				.filter( ( event ) => event.step === 'password' )
				.map( ( event ) => event.path );
		expect( passwordPaths() ).toEqual( [ 'existing' ] );

		// The popup starts linking while the first account's type is still in the store.
		act( () => store.dispatch( { type: SOCIAL_LOGIN_REQUEST } ) );
		await act( async () => {
			store.dispatch( {
				type: SOCIAL_LOGIN_REQUEST_FAILURE,
				error: { code: 'user_exists', email: proof.socialAccountLinkEmail },
				authInfo: { service: 'google' },
			} );
		} );
		expect( store.getState().login.authAccountType ).toBeNull();
		expect( sequence() ).toEqual( [
			'login_visible.shown',
			'password.required',
			'ownership_proof.required',
		] );
		act( () =>
			store.dispatch( { type: LOGIN_AUTH_ACCOUNT_TYPE_REQUEST_SUCCESS, data: { type } } )
		);
		expect(
			screen.getByLabelText( /^Password$/ ).closest( '.login__form-password' )
		).toHaveAttribute( 'aria-hidden', String( type === 'passwordless' ) );
		expect( passwordPaths() ).toEqual( expected );
	} );

	it( 'takes user_exists to proof without a social failure or a hidden login view', async () => {
		const { props, update } = providerReturn( 'chatgpt' );
		props.loginSocialUser.mockRejectedValueOnce( { code: 'user_exists' } );
		props.createSocialUserFailed.mockImplementation( () => update( proof ) );
		await act( async () => social().handleLogin( { service: 'chatgpt' } ) );
		expect( props.createSocialUserFailed ).toHaveBeenCalledOnce();
		expect( sequence() ).toEqual( [ 'ownership_proof.required' ] );
	} );

	it( 'offers proof once and passes the code send to email tracking', async () => {
		const { update } = renderLogin( proof );
		update();
		await userEvent.click( screen.getByRole( 'button', { name: 'Email me a code' } ) );
		expect( sequence() ).toEqual( [ 'ownership_proof.required', 'method_selected.selected' ] );
		expect( steps()[ 1 ] ).toMatchObject( { method: 'email_code', path: 'linking' } );
		expect( sendEmailLogin ).toHaveBeenCalledWith( proof.socialAccountLinkEmail, {
			redirectTo: undefined,
			requestLoginEmailFormFlow: true,
			tokenType: 'code',
			mcpOAuth: {
				attempt: expect.objectContaining( attemptProperties ),
				entry: 'manual',
				path: 'linking',
			},
		} );
	} );

	it( 'separates a proof password choice from submission and an account switch', async () => {
		const user = userEvent.setup();
		renderLogin( {
			...proof,
			cancelSocialAccountConnectLinking: vi.fn(),
			resetAuthAccountType: vi.fn(),
			resetMagicLoginRequestForm: vi.fn(),
		} );
		await user.click( screen.getByRole( 'button', { name: 'Use your password instead' } ) );
		await user.type( screen.getByLabelText( /^Password$/ ), 'fixture' );
		await user.click( screen.getByRole( 'button', { name: /Log in and connect/ } ) );
		expect( sequence() ).toEqual( [
			'ownership_proof.required',
			'method_selected.selected',
			'password.required',
			'password.started',
			'password.success',
		] );
		await user.click( screen.getByRole( 'button', { name: 'Use a different account' } ) );
		expect( sequence().at( -1 ) ).toBe( 'link_choice.switch' );
		expect( steps().every( ( event ) => event.path === 'linking' ) ).toBe( true );
	} );

	it.each( [ 'success', 'failure' ] )(
		'uses the proof provider on social login %s',
		async ( result ) => {
			const loginSocialUser =
				result === 'success'
					? vi.fn().mockResolvedValue( undefined )
					: vi.fn().mockRejectedValue( { code: 'fixture' } );
			renderLogin( { ...proof, loginSocialUser } );
			const event = { currentTarget: { getAttribute: () => 'github' } };
			act( () => social().trackLoginAndRememberRedirect( event ) );
			await act( async () => social().handleLogin( { service: 'github' } ) );
			expect( sequence() ).toEqual( [
				'ownership_proof.required',
				'method_selected.selected',
				'social_login.' + result,
			] );
			expect( steps()[ 2 ] ).toMatchObject( {
				method: 'github',
				path: 'linking',
				entry: 'manual',
			} );
		}
	);

	it( 'requires an explicit ChatGPT link choice and keeps a failed retry distinct', async () => {
		vi.mocked( connectSocialUser )
			.mockReturnValueOnce( () => Promise.reject( { code: 'fixture', message: 'fixture' } ) )
			.mockReturnValueOnce( () => Promise.resolve() );
		const onSuccess = connectPrompt( 'chatgpt' );
		expect( sequence() ).toEqual( [ 'link_choice.shown' ] );
		const button = screen.getByRole( 'button', { name: 'Connect' } );
		await userEvent.click( button );
		await userEvent.click( button );
		expect( sequence() ).toEqual( [
			'link_choice.shown',
			'link_choice.selected',
			'link.started',
			'link.failure',
			'link_choice.selected',
			'link.started',
			'link.success',
		] );
		expect( steps()[ 3 ] ).toMatchObject( {
			entry: 'manual',
			path: 'linking',
			reason: 'link_failed',
		} );
		expect( onSuccess ).toHaveBeenCalledOnce();
	} );

	it( 'offers a manual retry only after a failed automatic Claude link', async () => {
		vi.mocked( connectSocialUser )
			.mockReturnValueOnce( () => Promise.reject( { code: 'fixture' } ) )
			.mockReturnValueOnce( () => Promise.resolve() );
		const onSuccess = connectPrompt( 'claude' );
		const button = await screen.findByRole( 'button', { name: 'Connect' } );
		expect( sequence() ).toEqual( [ 'link.started', 'link.failure', 'link_choice.shown' ] );
		expect( steps()[ 0 ] ).toMatchObject( { method: 'claude', path: 'linking', entry: 'auto' } );
		await userEvent.click( button );
		await waitFor( () => expect( onSuccess ).toHaveBeenCalledOnce() );
		expect( sequence().slice( 3 ) ).toEqual( [
			'link_choice.selected',
			'link.started',
			'link.success',
		] );
	} );

	it( 'records a successful automatic Claude link once with no offered choice', async () => {
		vi.mocked( connectSocialUser ).mockReturnValueOnce( () => Promise.resolve() );
		const onSuccess = connectPrompt( 'claude' );
		await waitFor( () => expect( onSuccess ).toHaveBeenCalledOnce() );
		expect( connectSocialUser ).toHaveBeenCalledOnce();
		expect( sequence() ).toEqual( [ 'link.started', 'link.success' ] );
	} );
} );

describe( 'MCP login form', () => {
	it( 'does not claim consent cancellation or reveal login after a provider denial', () => {
		saveChatGPTConnectorRedirect( getConnectorRequest( '?resume=' + 'r'.repeat( 43 ) ) );
		providerReturn( 'chatgpt', {}, { error: 'access_denied' } );
		act( () => social().handleSocialError() );
		act( () => social().handleSocialError() );
		expect( browserLocation.replace ).toHaveBeenCalledOnce();
		expect( sequence() ).toEqual( [] );
	} );

	it.each( [ 'chatgpt', 'claude' ] )( 'counts a revealed %s form once', ( service ) => {
		const { update } = providerReturn( service );
		expect( screen.getByLabelText( /username/i ) ).not.toBeVisible();
		update();
		expect( steps() ).toEqual( [] );
		act( () => social().handleSocialError() );
		expect( screen.getByLabelText( /username/i ) ).toBeVisible();
		act( () => social().handleSocialError() );
		update();
		expect( steps() ).toEqual( [
			{
				step: 'login_visible',
				result: 'shown',
				method: 'unknown',
				entry: 'unknown',
				path: 'unknown',
			},
		] );
	} );

	it.each( [ 'chatgpt', 'claude' ] )(
		'keeps the form hidden on a successful %s return',
		async ( service ) => {
			const { props, update } = providerReturn( service );
			await act( async () => social().handleLogin( { service } ) );
			update();
			expect( props.onSuccess ).toHaveBeenCalledOnce();
			expect( sequence() ).toEqual( [ 'social_login.success' ] );
			expect( steps()[ 0 ] ).toMatchObject( {
				method: service,
				path: 'existing',
				entry: 'unknown',
			} );
		}
	);

	it( 'keeps a covered or unrelated login out and counts a fresh attempt once', () => {
		const { update } = renderLogin( { isOneTapAuth: true } );
		update( { currentQuery: {}, isOneTapAuth: false } );
		expect( steps() ).toEqual( [] );
		update( { isOneTapAuth: false } );
		update( { isOneTapAuth: false } );
		expect( sequence() ).toEqual( [ 'login_visible.shown' ] );
	} );

	it( 'counts one selection per provider click separately from a social response', async () => {
		const { props } = renderLogin();
		const event = { currentTarget: { getAttribute: () => 'google' } };
		act( () => social().trackLoginAndRememberRedirect( event, true ) );
		await act( async () => social().handleLogin( { service: 'google', access_token: 'fixture' } ) );
		expect( props.onSuccess ).toHaveBeenCalledOnce();
		expect( sequence() ).toEqual( [
			'login_visible.shown',
			'method_selected.selected',
			'social_login.success',
		] );
		expect( steps()[ 1 ] ).toMatchObject( { method: 'google', entry: 'manual', path: 'unknown' } );
		expect( steps()[ 2 ] ).toMatchObject( { method: 'google', path: 'existing' } );
	} );

	it( 'keeps a normal provider login outside the funnel', async () => {
		const { props } = renderLogin( { currentQuery: {} } );
		const event = { currentTarget: { getAttribute: () => 'google' } };
		act( () => social().trackLoginAndRememberRedirect( event ) );
		await act( async () => social().handleLogin( { service: 'google' } ) );
		expect( props.onSuccess ).toHaveBeenCalledOnce();
		expect( steps() ).toEqual( [] );
	} );

	it( 'records an actual failed social response before the form appears', async () => {
		const loginSocialUser = vi
			.fn()
			.mockRejectedValue( { code: 'access_denied', message: 'fixture' } );
		providerReturn( 'chatgpt', { loginSocialUser } );
		await act( async () => social().handleLogin( { service: 'chatgpt' } ) );
		expect( sequence() ).toEqual( [ 'social_login.failure', 'login_visible.shown' ] );
		expect( JSON.stringify( steps() ) ).not.toMatch( /fixture|access_denied|cancel/ );
	} );

	it( 'does not attribute a late result to a fresh login', async () => {
		const pending = Promise.withResolvers();
		const { props, update } = renderLogin( { loginSocialUser: () => pending.promise } );
		act( () => social().handleLogin( { service: 'google' } ) );
		update( { currentQuery: {} } );
		await act( async () => pending.resolve() );
		expect( sequence() ).toEqual( [ 'login_visible.shown' ] );
		expect( props.onSuccess ).toHaveBeenCalledOnce();
	} );

	it( 'drops a late exchange from the initial route after a new login opens', async () => {
		const { props, update } = providerReturn( 'chatgpt' );
		const handler = social().handleLogin;
		update( { currentQuery: getMcpOAuthQuery(), currentRoute: '/log-in', socialService: null } );
		await act( async () => handler( { service: 'chatgpt' } ) );
		expect( props.onSuccess ).toHaveBeenCalledOnce();
		expect( sequence() ).toEqual( [ 'login_visible.shown' ] );
	} );

	it.each( [ 'apple', 'google' ] )(
		'drops a stale %s popup but allows a fresh click on the new route',
		async ( service ) => {
			const { props, update } = renderLogin();
			const handler = social().handleLogin;
			const event = { currentTarget: { getAttribute: () => service } };
			act( () => social().trackLoginAndRememberRedirect( event ) );
			const currentQuery = getMcpOAuthQuery();
			update( { currentQuery } );
			act( () => social().trackLoginAndRememberRedirect( event ) );
			await act( async () => handler( { service }, null ) );
			await act( async () =>
				social().handleLogin( { service }, getMcpOAuthLoginAttempt( currentQuery ) )
			);
			expect( props.onSuccess ).toHaveBeenCalledTimes( 2 );
			expect( sequence() ).toEqual( [
				'login_visible.shown',
				'method_selected.selected',
				'login_visible.shown',
				'method_selected.selected',
				'social_login.success',
			] );
		}
	);

	it( 'expires a pending response without affecting login', async () => {
		const start = Date.now();
		const clock = vi.spyOn( Date, 'now' ).mockReturnValue( start );
		const pending = Promise.withResolvers();
		const { props } = providerReturn( 'claude', { loginSocialUser: () => pending.promise } );
		act( () => social().handleLogin( { service: 'claude' } ) );
		clock.mockReturnValue( start + 900000 );
		await act( async () => pending.resolve() );
		expect( props.onSuccess ).toHaveBeenCalledOnce();
		expect( steps() ).toEqual( [] );
	} );

	it( 'ignores an opt-out or a thrown tracker without changing login', async () => {
		vi.mocked( getTrackingPrefs ).mockReturnValue( { buckets: { analytics: false } } );
		const { props } = renderLogin();
		expect( steps() ).toEqual( [] );
		vi.mocked( getTrackingPrefs ).mockReturnValue( { buckets: { analytics: true } } );
		vi.mocked( recordTracksEvent ).mockImplementationOnce( () => {
			throw new Error( 'Blocked' );
		} );
		await act( async () => social().handleLogin( { service: 'google' } ) );
		expect( props.onSuccess ).toHaveBeenCalledOnce();
	} );

	it( 'counts a visible password challenge once and keeps retry outcomes separate', async () => {
		const user = userEvent.setup();
		const loginUser = vi
			.fn()
			.mockRejectedValueOnce( { code: 'incorrect_password' } )
			.mockResolvedValueOnce();
		const { props, update } = renderLogin( { loginUser, userEmail: 'fixture' } );
		const password = screen.getByLabelText( /^Password$/ );
		expect( password ).toHaveAttribute( 'tabindex', '-1' );
		expect( sequence() ).toEqual( [ 'login_visible.shown' ] );
		update( { hasAccountTypeLoaded: true, accountType: 'regular' } );
		await user.type( password, 'fixture' );
		await user.click( screen.getByRole( 'button', { name: 'Log in' } ) );
		await user.click( screen.getByRole( 'button', { name: 'Log in' } ) );
		expect( sequence() ).toEqual( [
			'login_visible.shown',
			'password.required',
			'method_selected.selected',
			'password.started',
			'password.failure',
			'method_selected.selected',
			'password.started',
			'password.success',
		] );
		expect( steps()[ 4 ] ).toMatchObject( { method: 'password', reason: 'verification_failed' } );
		expect( loginUser ).toHaveBeenCalledTimes( 2 );
		expect( props.onSuccess ).toHaveBeenCalledOnce();
	} );

	it.each( [ 'network_error', 'compromisable_account', undefined ] )(
		'does not label %s as a wrong password',
		async ( code ) => {
			renderLogin( {
				loginUser: vi.fn().mockRejectedValue( { code } ),
				hasAccountTypeLoaded: true,
				accountType: 'regular',
			} );
			const input = screen.getByLabelText( /^Password$/ );
			fireEvent.change( input, { target: { value: 'fixture' } } );
			await act( async () => fireEvent.submit( input.closest( 'form' ) ) );
			expect( steps().at( -1 ) ).toMatchObject( {
				step: 'password',
				result: 'failure',
				reason: 'other',
			} );
		}
	);

	it( 'does not send a password outcome for an aborted login or a blocked submit', async () => {
		const loginUser = vi.fn().mockResolvedValue( false );
		const { update } = renderLogin( {
			loginUser,
			hasAccountTypeLoaded: true,
			accountType: 'regular',
		} );
		const input = screen.getByLabelText( /^Password$/ );
		fireEvent.change( input, { target: { value: 'fixture' } } );
		await act( async () => fireEvent.submit( input.closest( 'form' ) ) );
		update( { blackbox: { isSubmitBlocked: true } } );
		fireEvent.submit( input.closest( 'form' ) );
		expect( loginUser ).toHaveBeenCalledOnce();
		expect( sequence() ).toEqual( [
			'login_visible.shown',
			'password.required',
			'method_selected.selected',
			'password.started',
		] );
	} );
} );

describe( 'MCP provider departures from the login form', () => {
	const target = () => getMcpOAuthQuery().redirect_to;
	const paired = () => ( {
		redirect_to: '/setup/onboarding/domains?' + new URLSearchParams( { redirect_to: target() } ),
		signup_url: '/setup/onboarding/user',
	} );

	it.each( [ false, true ] )(
		'uses only the captured login for Claude auto-start with a mixed redirect: %s',
		( mixed ) => {
			const destination = getMcpOAuthQuery();
			const redirectTo =
				destination.redirect_to + '&idp_hint=claude&redirect_uri=https%3A%2F%2Fclaude.ai%2Ffixture';
			const query = { redirect_to: redirectTo, ...( mixed && { oauth2_redirect: 'x' } ) };
			captureMcpOAuthLogin( {
				query,
				querystring: new URLSearchParams( query ).toString(),
				params: {},
				pathname: '/log-in',
			} );
			const attempt = getMcpOAuthLoginAttempt( query );
			expect( Boolean( attempt ) ).toBe( ! mixed );
			const live = getMcpOAuthLoginAttempt( destination );
			const earlier = { ...live, attempt_id: 'b'.repeat( 32 ) };
			saveMcpOAuthHandoff( earlier, 'claude' );
			expect( readMcpOAuthHandoff( 'claude', earlier ) ).toEqual( earlier );
			renderLogin( { currentQuery: query, redirectTo, claudeStartUrl: '/provider' } );
			expect( browserLocation.replace ).toHaveBeenCalledExactlyOnceWith( '/provider' );
			expect( sessionStorage.getItem( 'login_redirect_to' ) ).toBe( redirectTo );
			expect( sequence() ).toEqual( mixed ? [] : [ 'provider_handoff.started' ] );
			expect( readMcpOAuthHandoff( 'claude', earlier ) ).toBeNull();
			expect( readMcpOAuthHandoff( 'claude', live ) ).toEqual( attempt );
		}
	);

	// Open a login page, click the real provider button, then drop the page.
	async function leave( service, query ) {
		captureMcpOAuthLogin( {
			query,
			querystring: new URLSearchParams( query ).toString(),
			params: {},
			pathname: '/log-in',
			store: { getState: () => ( {} ) },
		} );
		const view = renderLogin( { currentQuery: query, redirectTo: query.redirect_to } );
		const name = { claude: 'Claude', chatgpt: 'ChatGPT', github: 'GitHub' }[ service ];
		fireEvent.click( screen.getByRole( 'button', { name: 'Continue with ' + name } ) );
		expect( browserLocation.assign ).toHaveBeenCalled();
		view.unmount();
		recordTracksEvent.mockClear();
	}

	async function comeBack( service ) {
		const pathname = '/log-in/' + service + '/callback';
		const query = { service, code: 'fixture-' + Math.random(), state: 'fixture' };
		captureMcpOAuthLogin( {
			query,
			querystring: new URLSearchParams( query ).toString(),
			params: { socialService: service },
			pathname,
			store: { getState: () => ( { route: { query: { initial: query } } } ) },
		} );
		vi.mocked( exchangeSocialAuthCode ).mockRejectedValue( { code: 'invalid_auth_code' } );
		renderLogin( { socialService: service, currentRoute: pathname, currentQuery: query } );
		await waitFor( () => expect( exchangeSocialAuthCode ).toHaveBeenCalled() );
		await act( async () => {} );
	}

	beforeEach( useRealSocialButtons );

	it.each( [ 'claude', 'chatgpt', 'github' ] )(
		'records a failed %s exchange after a paired Stepper login',
		async ( service ) => {
			await leave( service, paired() );
			await comeBack( service );
			const returned = sequence().filter( ( step ) => step !== 'login_visible.shown' );
			expect( returned ).toEqual( [ 'provider_return.returned', 'exchange.failure' ] );
		}
	);

	it.each( [ 'claude', 'chatgpt', 'github' ] )(
		'records nothing for an ordinary %s login after an abandoned MCP login',
		async ( service ) => {
			await leave( service, getMcpOAuthQuery() );
			await leave( service, {} );
			await comeBack( service );
			expect( sequence() ).toEqual( [] );
		}
	);
} );
