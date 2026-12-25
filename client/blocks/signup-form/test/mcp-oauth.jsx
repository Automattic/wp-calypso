/**
 * @vitest-environment jsdom
 * @vitest-environment-options { "url": "https://wordpress.com/" }
 */
import { getTrackingPrefs, recordTracksEvent } from '@automattic/calypso-analytics';
import config from '@automattic/calypso-config';
import page from '@automattic/calypso-router';
import { browserLocation } from '@automattic/calypso-url';
import requestExternalAccess from '@automattic/request-external-access';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect } from 'react';
import { useStore } from 'react-redux';
import { MemoryRouter, Navigate } from 'react-router-dom';
import { vi } from 'vitest';
import wpcomRequest from 'wpcom-proxy-request';
import { getBlackboxSessionId } from 'calypso/blocks/login/utils/get-blackbox-session-id';
import StepperUser from 'calypso/landing/stepper/declarative-flow/internals/steps-repository/__user';
import { getMcpOAuthAttempt, saveMcpOAuthHandoff } from 'calypso/lib/login/mcp-oauth-attempt';
import { createAccount } from 'calypso/lib/signup/api/account';
import wpcom from 'calypso/lib/wp';
import {
	attemptProperties,
	getMcpOAuthQuery,
	getRecordedSteps,
} from 'calypso/login/magic-login/test/fixtures/mcp-oauth-query';
import flows from 'calypso/signup/config/flows';
import steps from 'calypso/signup/config/steps';
import Signup from 'calypso/signup/main';
import ClassicUser from 'calypso/signup/steps/user';
import WpcomLoginForm from 'calypso/signup/wpcom-login-form';
import loginReducer from 'calypso/state/login/reducer';
import { postLoginRequest } from 'calypso/state/login/utils';
import { errorNotice } from 'calypso/state/notices/actions';
import { setRoute } from 'calypso/state/route/actions';
import routeReducer from 'calypso/state/route/reducer';
import signupReducer from 'calypso/state/signup/reducer';
import uiReducer from 'calypso/state/ui/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';

vi.mock( '@automattic/calypso-analytics', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	getTrackingPrefs: vi.fn(),
	recordTracksEvent: vi.fn(),
} ) );
vi.mock( 'calypso/blocks/login/blackbox-challenge' );
vi.mock( '@automattic/request-external-access', () => ( { default: vi.fn() } ) );
vi.mock( 'wpcom-proxy-request', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	default: vi.fn(),
	reloadProxy: vi.fn(),
	requestAllBlogsAccess: vi.fn(),
} ) );
vi.mock( 'calypso/state/notices/actions', async ( importOriginal ) => {
	const actions = await importOriginal();
	return { ...actions, errorNotice: vi.fn( actions.errorNotice ) };
} );
vi.mock( '@automattic/calypso-router', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	default: vi.fn(),
} ) );
vi.mock( '@automattic/load-script', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	loadScript: vi.fn().mockResolvedValue( undefined ),
} ) );
vi.mock( 'calypso/components/data/document-head', () => ( { default: () => null } ) );
vi.mock( 'calypso/blocks/login/utils/get-blackbox-session-id', () => ( {
	getBlackboxSessionId: vi.fn(),
} ) );
vi.mock( 'calypso/lib/analytics/recaptcha', () => ( { initGoogleRecaptcha: async () => null } ) );
vi.mock( 'calypso/lib/signup/api/account', () => ( { createAccount: vi.fn() } ) );
vi.mock( 'calypso/signup/wpcom-login-form', () => ( { default: vi.fn( () => null ) } ) );
vi.mock( 'calypso/state/login/actions/remote-login-user', () => ( {
	remoteLoginUser: vi.fn().mockResolvedValue( undefined ),
} ) );
vi.mock( 'calypso/state/login/utils', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	postLoginRequest: vi.fn(),
} ) );
vi.mock( 'calypso/state/current-user/actions', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	fetchCurrentUser: () => () => Promise.resolve(),
} ) );

const events = () =>
	getRecordedSteps( recordTracksEvent ).filter( ( { step } ) =>
		[ 'signup_visible', 'method_selected', 'account_create' ].includes( step )
	);
const sequence = () => events().map( ( { step, result } ) => step + '.' + result );
const stepNames = () => getRecordedSteps( recordTracksEvent ).map( ( { step } ) => step );
const userStep = flows.getFlow( 'account', false ).steps[ 0 ];
const createByEmail = vi.fn();
const submitEmail = () =>
	userEvent.type( screen.getByRole( 'textbox', { name: /email/i } ), 'test@example.com{Enter}' );

function ClassicSignup( { query, hash } ) {
	const store = useStore();
	return (
		<Signup
			store={ store }
			path="/start/account"
			flowName="account"
			stepName={ userStep }
			stepComponent={ ClassicUser }
			initialContext={ {
				canonicalPath: '/start/account',
				query,
				hash,
				querystring: new URLSearchParams( query ).toString(),
			} }
		/>
	);
}

// What a provider click leaves for its return: the destination, and the departure that confirms it.
function saveDeparture( provider, redirectTo = getMcpOAuthQuery().redirect_to ) {
	window.sessionStorage.setItem( 'signup_redirect_to', redirectTo );
	saveMcpOAuthHandoff(
		getMcpOAuthAttempt( redirectTo ),
		provider === 'paypal' ? 'other' : provider
	);
}

const reducers = { login: loginReducer, route: routeReducer, signup: signupReducer, ui: uiReducer };

function signupForm( surface, query, hash, flow = 'onboarding', nextQuery ) {
	const path = '/setup/' + flow + '/user?';
	return surface === 'classic' ? (
		<ClassicSignup query={ nextQuery ?? query } hash={ nextQuery ? undefined : hash } />
	) : (
		<MemoryRouter initialEntries={ [ path + new URLSearchParams( query ) ] }>
			<StepperUser flow={ flow } stepName="user" navigation={ { submit: vi.fn() } } />
			{ nextQuery && <Navigate to={ path + new URLSearchParams( nextQuery ) } /> }
		</MemoryRouter>
	);
}

function renderSignup( surface, query = getMcpOAuthQuery(), hash, flow ) {
	const form = ( nextQuery ) => signupForm( surface, query, hash, flow, nextQuery );
	const view = renderWithProvider( form(), {
		reducers,
		initialState: { route: { query: { current: query, initial: query } } },
	} );
	return { ...view, reenter: ( nextQuery ) => view.rerender( form( nextQuery ) ) };
}

// The first Redux query survives navigation, even when signup unmounts between entries.
function signupRoutes( surface, initial ) {
	const path = surface === 'classic' ? '/start/account' : '/setup/onboarding/user';
	function Route( { query } ) {
		const store = useStore();
		useEffect( () => {
			store.dispatch( setRoute( path, query ) );
		}, [ store, query ] );
		return null;
	}
	const { rerender } = renderWithProvider( <Route query={ initial } />, { reducers } );
	return ( query, current = query ) => {
		rerender( <Route query={ current } /> );
		rerender( signupForm( surface, query ) );
	};
}

function mockPopup( provider ) {
	const opened = vi.fn();
	if ( provider === 'google' ) {
		wpcomRequest.mockImplementation( async () => ( {
			nonce: 'nonce-' + opened.mock.calls.length,
		} ) );
		const initCodeClient = ( { callback, state } ) => ( {
			requestCode: () => opened( () => callback( { code: 'fixture', state } ) ),
		} );
		vi.stubGlobal( 'google', { accounts: { oauth2: { initCodeClient } } } );
	} else {
		const isEnabled = config.isEnabled;
		vi.spyOn( config, 'isEnabled' ).mockImplementation( ( flag ) =>
			flag.startsWith( 'sign-in-with-apple' ) ? flag === 'sign-in-with-apple' : isEnabled( flag )
		);
		requestExternalAccess.mockImplementation( ( url, respond ) =>
			opened( () => respond( { keyring_id: 1, id_token: 'fixture' } ) )
		);
	}
	return async () => {
		const index = opened.mock.calls.length;
		await userEvent.click(
			screen.getByRole( 'button', { name: new RegExp( 'Continue with ' + provider, 'i' ) } )
		);
		await waitFor( () => expect( opened ).toHaveBeenCalledTimes( index + 1 ) );
		return opened.mock.calls[ index ][ 0 ];
	};
}

const nextAttemptId = 'b'.repeat( 32 );
async function enterAnotherAttempt( reenter ) {
	const redirect = new URL( getMcpOAuthQuery().redirect_to );
	redirect.searchParams.set( 'oauth2_1_funnel_attempt', nextAttemptId );
	reenter( { redirect_to: redirect.href } );
	await waitFor( () =>
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_mcp_oauth_login_step',
			expect.objectContaining( { step: 'signup_visible', attempt_id: nextAttemptId } )
		)
	);
}

beforeEach( () => {
	vi.clearAllMocks();
	getTrackingPrefs.mockReturnValue( { buckets: { analytics: true } } );
	getBlackboxSessionId.mockResolvedValue( undefined );
	vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
	vi.spyOn( wpcom, 'isTokenLoaded' ).mockReturnValue( true );
	vi.spyOn( wpcom, 'loadToken' ).mockImplementation( () => {} );
	createByEmail.mockRejectedValue( { error: 'throttled' } );
	vi.spyOn( wpcom.req, 'post' ).mockImplementation( ( endpoint, body ) =>
		endpoint === '/users/new' ? createByEmail( body ) : Promise.resolve( {} )
	);
	postLoginRequest.mockResolvedValue( { body: { data: { access_token: 'fixture' } } } );
} );

afterEach( () => {
	window.history.replaceState( null, '', '/' );
	window.sessionStorage.clear();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
} );

describe.each( [ 'classic', 'stepper' ] )( '%s signup', ( surface ) => {
	it.each( [ 'direct signup', 'GitHub return' ] )(
		'ignores an old Google denial on %s',
		( entry ) => {
			const mount = signupRoutes( surface, { state: 'old', error: 'access_denied' } );
			const direct = entry === 'direct signup';
			const query = getMcpOAuthQuery();
			if ( ! direct ) {
				saveDeparture( 'github', query.redirect_to );
			}
			mount( direct ? query : { service: 'github', state: 'new', code: 'new' } );
			expect( postLoginRequest ).not.toHaveBeenCalled();
			expect( errorNotice ).not.toHaveBeenCalled();
			expect( stepNames() ).toEqual( direct ? [ 'signup_visible' ] : [] );
		}
	);

	it.each( [
		[ 'Google', 'denial' ],
		[ 'Google', 'failed exchange' ],
		[ 'GitHub', 'failed exchange' ],
	] )(
		'ignores an old %s %s when signup remounts on another return',
		async ( provider, failure ) => {
			const exchange = failure === 'failed exchange';
			const initial = {
				...( provider === 'GitHub' && { service: 'github' } ),
				state: 'old',
				...( exchange ? { code: 'old' } : { error: 'access_denied' } ),
			};
			const mount = signupRoutes( surface, initial );
			postLoginRequest.mockRejectedValue( new Error( 'fixture' ) );
			const old = new URL( getMcpOAuthQuery().redirect_to );
			old.searchParams.set( 'oauth2_1_funnel_attempt', 'b'.repeat( 32 ) );
			saveDeparture( provider.toLowerCase(), old.href );
			mount( initial );
			await waitFor( () =>
				expect( recordTracksEvent ).toHaveBeenCalledWith(
					'calypso_mcp_oauth_login_step',
					expect.objectContaining( { step: 'signup_visible' } )
				)
			);
			vi.clearAllMocks();

			saveDeparture( exchange ? 'google' : 'github' );
			mount( { ...( ! exchange && { service: 'github' } ), state: 'new', code: 'new' } );
			await waitFor( () => expect( errorNotice ).toHaveBeenCalledTimes( exchange ? 1 : 0 ) );
			expect( postLoginRequest ).toHaveBeenCalledTimes( exchange ? 1 : 0 );
			expect( getRecordedSteps( recordTracksEvent ) ).toEqual( [] );
		}
	);

	function mockSocialSignup( provider ) {
		const classic = vi
			.spyOn( steps[ userStep ], 'apiRequestFunction' )
			.mockImplementation( () => {} );
		const account = { username: 'fixture', bearer_token: 'fixture', marketing_price_group: '' };
		createAccount.mockResolvedValue( { ...account, created_account: true } );
		return async () => {
			const submit = surface === 'classic' ? classic : createAccount;
			await waitFor( () => expect( submit ).toHaveBeenCalledOnce() );
			const request = submit.mock.calls[ 0 ][ surface === 'classic' ? 2 : 0 ];
			expect( request ).not.toHaveProperty( 'mcpOAuthAttempt' );
			expect( request ).not.toHaveProperty( 'mcpSocialAttempt' );
			expect( request ).not.toHaveProperty( 'attempt' );
			expect( request.userData ).toEqual(
				provider === 'apple'
					? { service: provider, keyring_id: 1, id_token: 'fixture' }
					: { service: provider, access_token: 'fixture' }
			);
			expect(
				postLoginRequest.mock.calls.map( ( [ endpoint, body ] ) => [ endpoint, body.service ] )
			).toEqual( [
				...( provider === 'apple' ? [] : [ [ 'exchange-social-auth-code', provider ] ] ),
				...( surface === 'classic' ? [ [ 'social-login-endpoint', provider ] ] : [] ),
			] );
			if ( surface === 'classic' ) {
				const [ finish ] = classic.mock.calls[ 0 ];
				await act( () =>
					finish( undefined, { ...account, social_service: provider, is_new_account: true } )
				);
			}
			await waitFor( () => expect( WpcomLoginForm ).toHaveBeenCalled() );
			// The original response still reaches login, even if a new signup is now visible.
			expect(
				recordTracksEvent.mock.calls
					.filter(
						( [ name, props ] ) =>
							name === 'calypso_mcp_oauth_login_step' && props.attempt_id === nextAttemptId
					)
					.map( ( [ , props ] ) => props.step + '.' + props.result )
			).toEqual( [] );
		};
	}

	it.each( [
		[ 'google', 'same entry' ],
		[ 'apple', 'same entry' ],
		[ 'google', 'new entry' ],
		[ 'apple', 'new entry' ],
		[ 'google', 'new click' ],
		[ 'apple', 'new click' ],
	] )( 'attributes the %s popup to its click, %s', async ( provider, scenario ) => {
		const click = mockPopup( provider );
		const finishSignup = mockSocialSignup( provider );
		const { reenter } = renderSignup( surface, { ref: 'previous' } );
		reenter( getMcpOAuthQuery() );
		const respond = await click();
		expect( getRecordedSteps( recordTracksEvent ) ).toMatchObject( [
			{ step: 'signup_visible' },
			{ step: 'method_selected', method: provider, entry: 'manual' },
			{ step: 'provider_handoff', method: provider, entry: 'manual' },
		] );
		const late = scenario !== 'same entry';
		if ( late ) {
			await enterAnotherAttempt( reenter );
		}
		if ( scenario === 'new click' ) {
			await click();
		}
		recordTracksEvent.mockClear();
		await act( async () => respond() );
		await finishSignup();
		expect( getRecordedSteps( recordTracksEvent ) ).toMatchObject( [
			{ step: 'provider_return', result: 'returned', method: provider, entry: 'manual' },
			...( provider === 'google'
				? [ { step: 'exchange', result: 'success', entry: 'manual' } ]
				: [] ),
			...( late
				? []
				: [
						{ step: 'account_create', result: 'started', method: provider },
						{ step: 'account_create', result: 'success', method: provider },
					] ),
		] );
	} );

	it.each( [ false, true ] )(
		'keeps a pending Google redirect exchange with its original signup after reentry, new click=%s',
		async ( clickedAgain ) => {
			const finishSignup = mockSocialSignup( 'google' );
			const click = mockPopup( 'google' );
			const exchange = Promise.withResolvers();
			postLoginRequest.mockReturnValueOnce( exchange.promise );
			saveDeparture( 'google' );
			const { reenter } = renderSignup( surface, { code: 'fixture', state: 'fixture' } );
			await waitFor( () => expect( postLoginRequest ).toHaveBeenCalledOnce() );
			expect( getRecordedSteps( recordTracksEvent ) ).toMatchObject( [
				{ step: 'provider_return', result: 'returned', method: 'google' },
			] );
			await enterAnotherAttempt( reenter );
			if ( clickedAgain ) {
				await click();
			}
			recordTracksEvent.mockClear();
			await act( async () => exchange.resolve( { body: { data: { access_token: 'fixture' } } } ) );
			await finishSignup();
			expect( getRecordedSteps( recordTracksEvent ) ).toMatchObject( [
				{ step: 'exchange', result: 'success', method: 'google' },
			] );
		}
	);

	it( 'ignores a Google redirect when only the state changed', async () => {
		const initial = { state: 'old', code: 'fixture' };
		const mount = signupRoutes( surface, initial );
		saveDeparture( 'google' );
		postLoginRequest.mockRejectedValueOnce( new Error( 'fixture' ) );
		mount( { ...initial, state: 'new' } );
		await waitFor( () => expect( errorNotice ).toHaveBeenCalledOnce() );
		expect( postLoginRequest ).toHaveBeenCalledOnce();
		expect( postLoginRequest.mock.calls[ 0 ][ 1 ].state ).toBe( 'old' );
		expect( stepNames() ).toEqual( [] );
	} );

	it.each( [ 'google', 'github' ] )(
		'keeps a valid old %s response out of a new signup',
		async ( provider ) => {
			const mount = signupRoutes( surface, {
				...( provider === 'github' && { service: provider } ),
				code: 'old',
				state: 'old',
			} );
			const finishSignup = mockSocialSignup( provider );
			mount( getMcpOAuthQuery() );
			await finishSignup();
			expect( stepNames() ).toEqual( [ 'signup_visible' ] );
		}
	);

	it( 'keeps the original Google callback when signup replaces the Redux query', async () => {
		const initial = { state: 'fixture', code: 'fixture' };
		const mount = signupRoutes( surface, initial );
		saveDeparture( 'google' );
		postLoginRequest.mockRejectedValueOnce( new Error( 'fixture' ) );
		mount( initial, {} );
		await waitFor( () => expect( errorNotice ).toHaveBeenCalledOnce() );
		expect( postLoginRequest ).toHaveBeenCalledOnce();
		expect( stepNames() ).toEqual( [ 'provider_return', 'exchange', 'signup_visible' ] );
	} );

	it.each( [ 'provider', 'exchange' ] )(
		'counts the form after a Google redirect %s failure',
		async ( failure ) => {
			saveDeparture( 'google' );
			const failedExchange = failure === 'exchange';
			if ( failedExchange ) {
				postLoginRequest.mockRejectedValueOnce( new Error( 'fixture' ) );
			}
			renderSignup( surface, {
				state: 'fixture',
				...( failedExchange ? { code: 'fixture' } : { error: 'access_denied' } ),
			} );
			await waitFor( () => expect( errorNotice ).toHaveBeenCalledTimes( failedExchange ? 1 : 0 ) );
			expect( postLoginRequest ).toHaveBeenCalledTimes( failedExchange ? 1 : 0 );
			expect( screen.getByRole( 'button', { name: /Continue with Google/i } ) ).toBeVisible();
			expect(
				getRecordedSteps( recordTracksEvent ).map( ( { step, result } ) => step + '.' + result )
			).toEqual(
				failedExchange
					? [ 'provider_return.returned', 'exchange.failure', 'signup_visible.shown' ]
					: [ 'provider_return.failure', 'signup_visible.shown' ]
			);
		}
	);

	it.each( [
		[ 'github', 'provider' ],
		[ 'github', 'exchange' ],
		[ 'chatgpt', 'provider' ],
		[ 'claude', 'exchange' ],
		[ 'paypal', 'exchange' ],
	] )(
		'counts the form after %s %s failure, preserving the error notice',
		async ( service, failure ) => {
			const isEnabled = config.isEnabled;
			vi.spyOn( config, 'isEnabled' ).mockImplementation(
				( flag ) => flag === 'sign-in-with-' + service || isEnabled( flag )
			);
			saveDeparture( service );
			const query = { service, state: 'fixture' };
			if ( failure === 'provider' ) {
				query.error = 'access_denied';
			} else {
				query.code = 'fixture';
				postLoginRequest.mockRejectedValueOnce( new Error( 'fixture' ) );
			}
			renderSignup( surface, query );
			await waitFor( () => expect( errorNotice ).toHaveBeenCalledOnce() );
			expect(
				screen.getByRole( 'button', { name: new RegExp( 'Continue with ' + service, 'i' ) } )
			).toBeVisible();
			expect( postLoginRequest ).toHaveBeenCalledTimes( failure === 'provider' ? 0 : 1 );
			expect(
				getRecordedSteps( recordTracksEvent ).map( ( { step, result } ) => step + '.' + result )
			).toEqual(
				failure === 'provider'
					? [ 'provider_return.failure', 'signup_visible.shown' ]
					: [ 'provider_return.returned', 'exchange.failure', 'signup_visible.shown' ]
			);
		}
	);

	it( 'ignores a failed exchange after leaving the signup attempt', async () => {
		saveDeparture( 'github' );
		const exchange = Promise.withResolvers();
		postLoginRequest.mockReturnValueOnce( exchange.promise );
		const { reenter } = renderSignup( surface, {
			service: 'github',
			state: 'fixture',
			code: 'fixture',
		} );
		await waitFor( () => expect( postLoginRequest ).toHaveBeenCalledOnce() );
		expect( events() ).toEqual( [] );
		reenter( {} );
		await act( async () => exchange.reject( new Error( 'fixture' ) ) );
		expect( errorNotice ).toHaveBeenCalledOnce();
		expect( postLoginRequest ).toHaveBeenCalledOnce();
		expect( events() ).toEqual( [] );
	} );

	it( 'counts visible signup once and a manual provider selection on click', async () => {
		renderSignup( surface );
		const github = screen.getByRole( 'button', { name: /Continue with GitHub/i } );
		expect( github ).toBeVisible();
		expect( sequence() ).toEqual( [ 'signup_visible.shown' ] );
		await userEvent.click( github );
		expect( sequence() ).toEqual( [ 'signup_visible.shown', 'method_selected.selected' ] );
		expect( events()[ 1 ] ).toMatchObject( { method: 'github', entry: 'manual' } );
		expect( getRecordedSteps( recordTracksEvent ).at( -1 ) ).toMatchObject( {
			step: 'provider_handoff',
			method: 'github',
		} );
		expect( browserLocation.assign ).toHaveBeenCalledOnce();
	} );

	it( 'keeps an ordinary signup outside the funnel', async () => {
		renderSignup( surface, {} );
		await userEvent.click( screen.getByRole( 'button', { name: /Continue with GitHub/i } ) );
		expect( browserLocation.assign ).toHaveBeenCalledOnce();
		expect( getRecordedSteps( recordTracksEvent ) ).toEqual( [] );
	} );

	it( 'records one email selection, a real creation request and its bounded failure', async () => {
		renderSignup( surface );
		await submitEmail();
		expect( await screen.findByText( /Too many attempts/i ) ).toBeVisible();
		expect( sequence() ).toEqual( [
			'signup_visible.shown',
			'method_selected.selected',
			'account_create.started',
			'account_create.failure',
		] );
		expect( events().at( -1 ) ).toEqual( {
			step: 'account_create',
			result: 'failure',
			method: 'email',
			entry: 'manual',
			path: 'unknown',
			reason: 'creation_failed',
		} );
		expect( createByEmail ).toHaveBeenCalledOnce();
		expect( JSON.stringify( createByEmail.mock.calls[ 0 ] ) ).not.toContain(
			attemptProperties.attempt_id
		);
	} );

	async function returnFromApple( { created, error } ) {
		const isEnabled = config.isEnabled;
		vi.spyOn( config, 'isEnabled' ).mockImplementation(
			( flag ) => flag.startsWith( 'sign-in-with-apple' ) || isEnabled( flag )
		);
		const hash = {
			client_id: config( 'apple_oauth_client_id' ),
			state: 'fixture',
			id_token: 'fixture',
		};
		window.history.replaceState( null, '', '/#' + new URLSearchParams( hash ) );
		window.sessionStorage.setItem( 'siwa_state', hash.state );
		saveDeparture( 'apple' );
		const account = { username: 'fixture', bearer_token: 'fixture', marketing_price_group: '' };
		if ( error ) {
			createAccount.mockRejectedValue( { error, data: { email: 'test@example.com' } } );
		} else {
			createAccount.mockResolvedValue( { ...account, created_account: created } );
		}
		const classic = vi
			.spyOn( steps[ userStep ], 'apiRequestFunction' )
			.mockImplementation( () => {} );
		const view = renderSignup( surface, {}, hash );
		if ( surface === 'classic' ) {
			await waitFor( () => expect( classic ).toHaveBeenCalledOnce() );
			const [ finish, , step ] = classic.mock.calls[ 0 ];
			expect( step ).not.toHaveProperty( 'mcpOAuthAttempt' );
			expect( step ).not.toHaveProperty( 'mcpSocialAttempt' );
			await act( () =>
				finish( error ? [ { error, email: 'test@example.com' } ] : undefined, {
					...account,
					social_service: step.service,
					is_new_account: created,
				} )
			);
		} else {
			await waitFor( () => expect( createAccount ).toHaveBeenCalledOnce() );
			expect( createAccount.mock.calls[ 0 ][ 0 ] ).not.toHaveProperty( 'mcpOAuthAttempt' );
		}
		expect( window.sessionStorage.getItem( 'signup_redirect_to' ) ).toBeNull();
		expect( window.sessionStorage.getItem( 'siwa_state' ) ).toBeNull();
		return view;
	}

	it.each( [
		[ 'attempt', 'b'.repeat( 32 ) ],
		[ 'integration', 'chatgpt' ],
	] )( 'ignores an older account notice when the signup %s changes', async ( key, value ) => {
		const { reenter } = await returnFromApple( { error: 'user_exists' } );
		const findLink = () => screen.findByRole( 'link', { name: /Log in to connect it/i } );
		await findLink();
		const redirect = new URL( getMcpOAuthQuery().redirect_to );
		redirect.searchParams.set( 'oauth2_1_funnel_' + key, value );
		recordTracksEvent.mockClear();
		reenter( { redirect_to: redirect.href } );
		await waitFor( () =>
			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_mcp_oauth_login_step',
				expect.objectContaining( {
					step: 'signup_visible',
					[ key === 'attempt' ? 'attempt_id' : key ]: value,
				} )
			)
		);
		await userEvent.click( await findLink() );
		expect( surface === 'classic' ? page : browserLocation.assign ).toHaveBeenCalledOnce();
		expect( recordTracksEvent ).not.toHaveBeenCalledWith(
			'calypso_mcp_oauth_login_step',
			expect.objectContaining( { result: 'switch' } )
		);
	} );

	it( 'keeps a pending result and one view across routes for the same attempt', async () => {
		const request = Promise.withResolvers();
		createByEmail.mockReturnValue( request.promise );
		const query = getMcpOAuthQuery();
		const { reenter } = renderSignup( surface, query );
		await submitEmail();
		await waitFor( () => expect( createByEmail ).toHaveBeenCalledOnce() );
		reenter( { ...query, ref: 'fixture' } );
		await act( async () => request.reject( { error: 'throttled' } ) );
		expect( await screen.findByText( /Too many attempts/i ) ).toBeVisible();
		expect( sequence() ).toEqual( [
			'signup_visible.shown',
			'method_selected.selected',
			'account_create.started',
			'account_create.failure',
		] );
	} );

	it.each( [
		[ true, 'success', 'new' ],
		[ false, 'switch', 'existing' ],
	] )(
		'uses the stored redirect once on Apple return, created_account=%s',
		async ( created, result, path ) => {
			await returnFromApple( { created } );
			await waitFor( () =>
				expect( sequence() ).toEqual( [ 'account_create.started', 'account_create.' + result ] )
			);
			expect( events()[ 1 ] ).toMatchObject( { method: 'apple', path } );
		}
	);

	it( 'counts a rejected social creation and the revealed form once', async () => {
		await returnFromApple( { error: 'throttled' } );
		await waitFor( () =>
			expect( sequence() ).toEqual( [
				'account_create.started',
				'account_create.failure',
				'signup_visible.shown',
			] )
		);
		expect( events()[ 1 ] ).toMatchObject( { method: 'apple', reason: 'creation_failed' } );
	} );

	it.each( [
		[ 'user_exists', /Log in to connect it/i ],
		[ '2FA_enabled', /Log in now/i ],
	] )( 'counts a switch only on following the %s notice', async ( error, name ) => {
		await returnFromApple( { error } );
		const link = await screen.findByRole( 'link', { name } );
		link.addEventListener( 'click', ( event ) => event.preventDefault() );
		expect( sequence() ).toEqual( [ 'account_create.started', 'signup_visible.shown' ] );
		await userEvent.click( link );
		expect( events().at( -1 ) ).toMatchObject( {
			result: 'switch',
			method: 'apple',
			path: 'existing',
		} );
	} );
} );

it.each( [ 'typed', 'prefilled, then chosen again', 'prefilled and submitted directly' ] )(
	'counts the social-first email choice once when the address is %s',
	async ( address ) => {
		const prefilled = address !== 'typed';
		const isDirect = address === 'prefilled and submitted directly';
		const isEnabled = config.isEnabled;
		vi.spyOn( config, 'isEnabled' ).mockImplementation(
			( flag ) => flag !== 'blackbox-signup' && isEnabled( flag )
		);
		const query = { ...getMcpOAuthQuery(), user_email: prefilled ? 'test@example.com' : '' };
		renderSignup( 'stepper', query, undefined, 'site-setup' );
		if ( prefilled && ! isDirect ) {
			await userEvent.click( screen.getByRole( 'button', { name: /^(Back|See all options)$/i } ) );
		}
		expect( sequence() ).toEqual( [ 'signup_visible.shown' ] );
		if ( ! isDirect ) {
			await userEvent.click( screen.getByRole( 'button', { name: /Continue with email/i } ) );
		}
		expect( sequence() ).toEqual( [
			'signup_visible.shown',
			...( isDirect ? [] : [ 'method_selected.selected' ] ),
		] );
		const email = screen.getByRole( 'textbox', { name: /email/i } );
		await userEvent.clear( email );
		await userEvent.type( email, 'test@example.com{Enter}' );
		expect( await screen.findByText( /Too many attempts/i ) ).toBeVisible();
		expect( sequence() ).toEqual( [
			'signup_visible.shown',
			'method_selected.selected',
			'account_create.started',
			'account_create.failure',
		] );
	}
);

it( 'does not count signup behind the one-tap loader', () => {
	const { container } = renderSignup( 'stepper', { oneTapAuth: '1', ...getMcpOAuthQuery() } );
	expect( container.querySelector( '.one-tap-auth-loader-overlay' ) ).toBeVisible();
	expect( events() ).toEqual( [] );
} );

it( 'does not count a failed provider return while the one-tap loader still covers signup', async () => {
	saveDeparture( 'github' );
	const { container } = renderSignup( 'stepper', {
		oneTapAuth: '1',
		service: 'github',
		state: 'fixture',
		error: 'access_denied',
	} );
	await waitFor( () => expect( errorNotice ).toHaveBeenCalledOnce() );
	expect( container.querySelector( '.one-tap-auth-loader-overlay' ) ).toBeVisible();
	expect( events() ).toEqual( [] );
} );

it.each( [
	[ 'newsletter', 'Back' ],
	[ 'site-setup', 'See all options' ],
] )( 'keeps a pending email creation on the %s signup after clicking %s', async ( flow, back ) => {
	const request = Promise.withResolvers();
	createByEmail.mockReturnValue( request.promise );
	renderSignup( 'stepper', getMcpOAuthQuery(), undefined, flow );
	await userEvent.click( screen.getByRole( 'button', { name: /Continue with email/i } ) );
	await submitEmail();
	await waitFor( () => expect( createByEmail ).toHaveBeenCalledOnce() );
	await userEvent.click( screen.getByRole( 'button', { name: back } ) );
	await act( async () =>
		request.resolve( { username: 'fixture', user_id: 1, bearer_token: 'fixture' } )
	);
	expect( sequence() ).toEqual( [
		'signup_visible.shown',
		'method_selected.selected',
		'account_create.started',
		'account_create.success',
	] );
} );

it( 'does not infer creation or a visible form from a code exchange alone', async () => {
	saveDeparture( 'github' );
	createAccount.mockResolvedValue( { username: 'fixture', bearer_token: 'fixture' } );
	renderSignup( 'stepper', { service: 'github', code: 'fixture', state: 'fixture' } );
	await waitFor( () => expect( createAccount ).toHaveBeenCalledOnce() );
	expect( getRecordedSteps( recordTracksEvent ).map( ( { step } ) => step ) ).toEqual( [
		'provider_return',
		'exchange',
		'account_create',
	] );
	expect( sequence() ).toEqual( [ 'account_create.started' ] );
} );

it( 'records one passwordless creation without inferring verification or sign-in', async () => {
	createByEmail.mockResolvedValue( { username: 'fixture', user_id: 1, bearer_token: 'fixture' } );
	renderSignup( 'classic' );
	await submitEmail();
	await waitFor( () =>
		expect( events().at( -1 ) ).toMatchObject( { result: 'success', path: 'new' } )
	);
	expect( getRecordedSteps( recordTracksEvent ).map( ( { step } ) => step ) ).toEqual( [
		'signup_visible',
		'method_selected',
		'account_create',
		'account_create',
	] );
} );

it( 'records a switch instead of a failure before the existing email redirect', async () => {
	createByEmail.mockRejectedValue( { error: 'email_exists' } );
	renderSignup( 'classic' );
	await submitEmail();
	await waitFor( () => expect( page ).toHaveBeenCalledOnce() );
	expect( sequence() ).toEqual( [
		'signup_visible.shown',
		'method_selected.selected',
		'account_create.started',
		'account_create.switch',
	] );
	expect( events().at( -1 ) ).toMatchObject( { method: 'email', path: 'existing' } );
} );

it( 'does not count invalid input or a blocked submission', async () => {
	getBlackboxSessionId.mockResolvedValue( null );
	renderSignup( 'classic' );
	const email = screen.getByRole( 'textbox', { name: /email/i } );
	await userEvent.type( email, 'invalid{Enter}' );
	expect( getBlackboxSessionId ).not.toHaveBeenCalled();
	await userEvent.clear( email );
	await submitEmail();
	await waitFor( () => expect( getBlackboxSessionId ).toHaveBeenCalledOnce() );
	expect( createByEmail ).not.toHaveBeenCalled();
	expect( sequence() ).toEqual( [ 'signup_visible.shown' ] );
} );

it( 'stops attributing an in-flight email request when classic signup is re-entered', async () => {
	const request = Promise.withResolvers();
	createByEmail.mockReturnValue( request.promise );
	const { reenter } = renderSignup( 'classic' );
	await submitEmail();
	await waitFor( () => expect( createByEmail ).toHaveBeenCalledOnce() );
	reenter( {} );
	await act( async () => request.reject( { error: 'throttled' } ) );
	expect( await screen.findByText( /Too many attempts/i ) ).toBeVisible();
	expect( sequence() ).toEqual( [
		'signup_visible.shown',
		'method_selected.selected',
		'account_create.started',
	] );
} );

it( 'respects an opt-out without blocking signup', async () => {
	getTrackingPrefs.mockReturnValue( { buckets: { analytics: false } } );
	renderSignup( 'classic' );
	await submitEmail();
	expect( await screen.findByText( /Too many attempts/i ) ).toBeVisible();
	expect( createByEmail ).toHaveBeenCalledOnce();
	expect( events() ).toEqual( [] );
} );

// Leave through the real buttons, then open the page that the provider returns to.
describe.each( [
	[ 'classic', 'classic', '/start/account' ],
	[ 'Stepper', 'stepper', '/setup/onboarding/user' ],
	[ 'localized Stepper', 'stepper', '/setup/onboarding/user/pt-br' ],
] )( 'provider returns to %s signup', ( label, surface, path ) => {
	const connection = ( id = attemptProperties.attempt_id ) => {
		const url = new URL( getMcpOAuthQuery().redirect_to );
		url.searchParams.set( 'oauth2_1_funnel_attempt', id );
		return { redirect_to: url.href };
	};
	const recorded = () =>
		recordTracksEvent.mock.calls
			.filter( ( [ name ] ) => name === 'calypso_mcp_oauth_login_step' )
			.map( ( [ , { attempt_id, step } ] ) => attempt_id[ 0 ] + ':' + step );
	const open = ( query ) => {
		window.history.replaceState( null, '', path + '?' + new URLSearchParams( query ) );
		return renderSignup( surface, query );
	};

	async function leave( provider, query ) {
		vi.clearAllMocks();
		const requestCode = vi.fn();
		wpcomRequest.mockResolvedValue( { nonce: 'fixture' } );
		const initCodeClient = vi.fn( () => ( { requestCode } ) );
		vi.stubGlobal( 'google', { accounts: { oauth2: { initCodeClient } } } );
		// Google leaves the page only when signup is itself in a popup.
		vi.stubGlobal( 'opener', provider === 'google' ? {} : null );
		const { unmount } = open( query );
		await userEvent.click(
			screen.getByRole( 'button', { name: new RegExp( 'Continue with ' + provider, 'i' ) } )
		);
		await waitFor( () =>
			expect( provider === 'google' ? requestCode : browserLocation.assign ).toHaveBeenCalled()
		);
		if ( provider === 'google' ) {
			expect( initCodeClient.mock.calls[ 0 ][ 0 ].ux_mode ).toBe( 'redirect' );
		}
		unmount();
	}

	async function comeBack( provider, type = 'navigate' ) {
		vi.clearAllMocks();
		performance.getEntriesByType = () => [ { type } ];
		postLoginRequest.mockRejectedValue( new Error( 'fixture' ) );
		const { unmount } = open( {
			...( provider !== 'google' && { service: provider } ),
			code: 'fixture',
			state: 'fixture',
		} );
		await waitFor( () => expect( errorNotice ).toHaveBeenCalledOnce() );
		expect( postLoginRequest ).toHaveBeenCalledOnce();
		unmount();
		return recorded();
	}

	afterEach( () => {
		delete performance.getEntriesByType;
	} );

	describe.each( [ 'github', 'google' ] )( 'through %s', ( provider ) => {
		it( 'credits the first arrival, but not a reload', async () => {
			await leave( provider, connection() );
			expect( recorded() ).toEqual( [
				'a:signup_visible',
				'a:method_selected',
				'a:provider_handoff',
			] );
			expect( await comeBack( provider ) ).toEqual( [
				'a:provider_return',
				'a:exchange',
				'a:signup_visible',
			] );
			expect( await comeBack( provider, 'reload' ) ).toEqual( [] );
		} );

		it( 'credits nothing to an ordinary signup after an abandoned one', async () => {
			await leave( provider, connection() );
			expect( sessionStorage.getItem( 'mcp_oauth_handoff' ) ).not.toBeNull();
			await leave( provider, { ref: 'fixture' } );
			expect( recorded() ).toEqual( [] );
			expect( sessionStorage.getItem( 'mcp_oauth_handoff' ) ).toBeNull();
			expect( await comeBack( provider ) ).toEqual( [] );
		} );

		it( 'credits nothing to an older callback opened with Back', async () => {
			await leave( provider, connection() );
			await comeBack( provider );
			await leave( provider, connection( 'b'.repeat( 32 ) ) );
			expect( await comeBack( provider, 'back_forward' ) ).toEqual( [] );
		} );

		it( 'credits nothing to a different provider or without consent', async () => {
			await leave( provider, connection() );
			expect( await comeBack( provider === 'github' ? 'google' : 'github' ) ).toEqual( [] );
			getTrackingPrefs.mockReturnValue( { buckets: { analytics: false } } );
			await leave( provider, connection() );
			getTrackingPrefs.mockReturnValue( { buckets: { analytics: true } } );
			expect( await comeBack( provider ) ).toEqual( [] );
		} );
	} );
} );
