/**
 * @vitest-environment jsdom
 */
import { recordTracksEvent } from '@automattic/calypso-analytics';
import config from '@automattic/calypso-config';
import { browserLocation } from '@automattic/calypso-url';
import requestExternalAccess from '@automattic/request-external-access';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import wpcomRequest from 'wpcom-proxy-request';
import {
	resetClaudeConnectorAutoStart,
	startClaudeConnectorAutoStart,
} from 'calypso/blocks/login/utils/claude-connector';
import { readMcpOAuthHandoff, saveMcpOAuthHandoff } from 'calypso/lib/login/mcp-oauth-attempt';
import { startConnectorLogin } from 'calypso/login/chatgpt-connector/redirect';
import {
	attemptProperties,
	getMcpOAuthQuery,
	getRecordedSteps,
} from 'calypso/login/magic-login/test/fixtures/mcp-oauth-query';
import {
	captureMcpOAuthLogin,
	getMcpOAuthLoginAttempt,
	getMcpOAuthSignupAttempt,
} from 'calypso/login/mcp-oauth-context';
import loginReducer from 'calypso/state/login/reducer';
import { postLoginRequest } from 'calypso/state/login/utils';
import routeReducer from 'calypso/state/route/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { AppleLoginButton } from '../apple';
import GoogleRedirect, { GoogleSocialButton } from '../google';
import { ChatGPTLoginButton, ClaudeLoginButton } from '../redirect-login-button';

vi.mock( '@automattic/calypso-analytics', async ( original ) => ( {
	...( await original() ),
	getTrackingPrefs: () => ( { buckets: { analytics: true } } ),
	recordTracksEvent: vi.fn(),
} ) );
vi.mock( 'calypso/state/login/utils', async ( original ) => ( {
	...( await original() ),
	postLoginRequest: vi.fn(),
} ) );
vi.mock( '@automattic/request-external-access', () => ( { default: vi.fn() } ) );
vi.mock( 'wpcom-proxy-request', () => ( { default: vi.fn() } ) );

function mount( button, initial, current = initial ) {
	return renderWithProvider( button, {
		initialState: { route: { query: { initial, current } } },
		reducers: { login: loginReducer, route: routeReducer },
	} );
}

function callback( service, values ) {
	const query = service === 'google' ? values : { service, ...values };
	sessionStorage.setItem( 'login_redirect_to', getMcpOAuthQuery().redirect_to );
	saveMcpOAuthHandoff( getMcpOAuthLoginAttempt( getMcpOAuthQuery() ), service );
	captureMcpOAuthLogin( {
		query,
		querystring: new URLSearchParams( query ).toString(),
		pathname: '/log-in/' + service + '/callback',
		params: { socialService: service },
		store: { getState: () => ( { route: { query: { initial: query } } } ) },
	} );
	return query;
}

const event = ( method, step, result, entry = 'unknown' ) => ( {
	method,
	step,
	result,
	entry,
	path: 'unknown',
} );
const steps = () => getRecordedSteps( recordTracksEvent );

beforeEach( () => {
	vi.clearAllMocks();
	vi.spyOn( config, 'isEnabled' ).mockImplementation( ( flag ) =>
		[ 'sign-in-with-chatgpt', 'sign-in-with-claude', 'sign-in-with-apple' ].includes( flag )
	);
	vi.spyOn( browserLocation, 'replace' ).mockImplementation( () => {} );
	vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
	postLoginRequest.mockResolvedValue( { body: { data: { access_token: 'unused' } } } );
} );

afterEach( () => {
	resetClaudeConnectorAutoStart();
	window.dispatchEvent( new PageTransitionEvent( 'pageshow', { persisted: true } ) );
	sessionStorage.clear();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
} );

test( 'only a successful automatic start sends a handoff, once per departure', () => {
	const query = getMcpOAuthQuery();
	const attempt = getMcpOAuthLoginAttempt( query );
	const url = query.redirect_to + '&idp_hint=claude&redirect_uri=https%3A%2F%2Fclaude.ai%2Ffixture';
	expect( startClaudeConnectorAutoStart( url, '', attempt ) ).toBe( false );
	expect( startClaudeConnectorAutoStart( url, '/provider', attempt ) ).toBe( true );
	expect( startClaudeConnectorAutoStart( url, '/provider', attempt ) ).toBe( false );
	expect( steps() ).toEqual( [ event( 'claude', 'provider_handoff', 'started', 'auto' ) ] );
	recordTracksEvent.mockClear();
	const resume = 'r'.repeat( 43 );
	const request = {
		resume,
		redirectTo: 'https://public-api.wordpress.com/oauth2-1/authorize/?chatgpt_resume=' + resume,
		attempt: { ...getMcpOAuthLoginAttempt( getMcpOAuthQuery() ), integration: 'chatgpt' },
	};
	startConnectorLogin( request, 'https://example.com/start' );
	startConnectorLogin( request, 'https://example.com/start' );
	expect( recordTracksEvent.mock.calls ).toEqual( [
		[
			'calypso_mcp_oauth_login_step',
			{
				...attemptProperties,
				site_context_source: 'none',
				integration: 'chatgpt',
				...event( 'chatgpt', 'provider_handoff', 'started', 'auto' ),
			},
		],
	] );
} );

test( 'keeps the connector separate from a manual provider choice and retry', () => {
	mount( <ChatGPTLoginButton responseHandler={ vi.fn() } isLogin />, getMcpOAuthQuery() );
	const button = screen.getByRole( 'button' );
	fireEvent.click( button );
	fireEvent.click( button );
	expect( browserLocation.assign ).toHaveBeenCalledTimes( 2 );
	expect( steps() ).toEqual(
		Array( 2 ).fill( event( 'chatgpt', 'provider_handoff', 'started', 'manual' ) )
	);
} );

test( 'an unrelated signup or account link replaces an earlier login departure', () => {
	const earlier = getMcpOAuthLoginAttempt( getMcpOAuthQuery() );
	for ( const props of [ {}, { isLogin: true, overrideRedirectUri: 'https://example.com/' } ] ) {
		saveMcpOAuthHandoff( earlier, 'claude' );
		const { unmount } = mount(
			<ClaudeLoginButton responseHandler={ vi.fn() } { ...props } />,
			getMcpOAuthQuery()
		);
		expect( readMcpOAuthHandoff( 'claude', earlier ) ).toEqual( earlier );
		fireEvent.click( screen.getByRole( 'button' ) );
		expect( browserLocation.assign ).toHaveBeenCalled();
		expect( readMcpOAuthHandoff( 'claude', earlier ) ).toBeNull();
		unmount();
	}
} );

test( 'records a callback before exchange and observes a remounted callback only once', async () => {
	const query = callback( 'claude', { code: 'synthetic', state: 'fixture' } );
	const response = vi.fn();
	const button = <ClaudeLoginButton isLogin responseHandler={ response } />;
	let complete;
	postLoginRequest.mockReturnValueOnce( new Promise( ( resolve ) => ( complete = resolve ) ) );
	const view = mount( button, query );
	expect( steps() ).toEqual( [ event( 'claude', 'provider_return', 'returned' ) ] );
	complete( { body: { data: { access_token: 'unused' } } } );
	await waitFor( () => expect( response ).toHaveBeenCalledOnce() );
	view.unmount();
	mount( button, query );
	await waitFor( () => expect( response ).toHaveBeenCalledTimes( 2 ) );
	expect( steps() ).toEqual( [
		event( 'claude', 'provider_return', 'returned' ),
		event( 'claude', 'exchange', 'success' ),
	] );
} );

test( 'records a failed exchange even without an error code, then a successful retry', async () => {
	const onError = vi.fn( () => true );
	const responseHandler = vi.fn();
	const button = (
		<ChatGPTLoginButton isLogin responseHandler={ responseHandler } onError={ onError } />
	);
	postLoginRequest.mockRejectedValueOnce( {} );
	const first = mount( button, callback( 'chatgpt', { code: 'try-one', state: 'first' } ) );
	await waitFor( () => expect( onError ).toHaveBeenCalled() );
	first.unmount();
	mount( button, callback( 'chatgpt', { code: 'try-two', state: 'second' } ) );
	await waitFor( () => expect( responseHandler ).toHaveBeenCalledOnce() );
	expect( steps() ).toEqual( [
		event( 'chatgpt', 'provider_return', 'returned' ),
		{ ...event( 'chatgpt', 'exchange', 'failure' ), reason: 'exchange_failed' },
		event( 'chatgpt', 'provider_return', 'returned' ),
		event( 'chatgpt', 'exchange', 'success' ),
	] );
} );

test.each( [ { error: 'access_denied' }, { code: 'without-state' } ] )(
	'does not call a rejected response a cancellation or exchange: %o',
	( values ) => {
		const query = callback( 'chatgpt', values );
		const button = (
			<ChatGPTLoginButton isLogin responseHandler={ vi.fn() } onError={ () => true } />
		);
		mount( button, query ).unmount();
		mount( button, query );
		expect( steps() ).toEqual( [ event( 'chatgpt', 'provider_return', 'failure' ) ] );
		expect( postLoginRequest ).not.toHaveBeenCalled();
	}
);

test( 'a new login never inherits a previous callback', async () => {
	const response = vi.fn();
	const query = callback( 'claude', { code: 'previous', state: 'previous' } );
	mount( <ClaudeLoginButton isLogin responseHandler={ response } />, query, getMcpOAuthQuery() );
	await waitFor( () => expect( response ).toHaveBeenCalled() );
	expect( steps() ).toEqual( [] );
} );

test( 'records the ChatGPT error only after scrubbing the address', () => {
	const query = callback( 'chatgpt', { error: 'access_denied' } );
	const previous = window.location.href;
	const seen = [];
	recordTracksEvent.mockImplementation( ( name ) => {
		if ( name === 'calypso_mcp_oauth_login_step' ) {
			seen.push( window.location.search );
		}
	} );
	try {
		window.history.replaceState(
			null,
			'',
			'/log-in/chatgpt/callback?service=chatgpt&error=access_denied'
		);
		mount(
			<ChatGPTLoginButton isLogin responseHandler={ vi.fn() } onError={ () => true } />,
			query
		);
		expect( seen ).toEqual( [ '?service=chatgpt' ] );
	} finally {
		window.history.replaceState( null, '', previous );
		recordTracksEvent.mockReset();
	}
} );

test.each( [ true, false ] )(
	'Google redirect without a service parameter, success %s',
	async ( ok ) => {
		const query = callback( 'google', {
			state: 'fixture',
			...( ok ? { code: 'example' } : { error: 'access_denied' } ),
		} );
		const responseHandler = vi.fn();
		mount( <GoogleRedirect isLogin responseHandler={ responseHandler } />, query );
		await waitFor( () => expect( responseHandler ).toHaveBeenCalledTimes( ok ? 1 : 0 ) );
		expect( postLoginRequest ).toHaveBeenCalledTimes( ok ? 1 : 0 );
		expect( steps() ).toEqual( [
			event( 'google', 'provider_return', ok ? 'returned' : 'failure' ),
			...( ok ? [ event( 'google', 'exchange', 'success' ) ] : [] ),
		] );
	}
);

test( 'uses the original signup attempt on the replacement route', async () => {
	const response = vi.fn();
	const query = { service: 'chatgpt', code: 'signup', state: 'fixture' };
	sessionStorage.setItem( 'signup_redirect_to', getMcpOAuthQuery().redirect_to );
	saveMcpOAuthHandoff( getMcpOAuthLoginAttempt( getMcpOAuthQuery() ), 'chatgpt' );
	const attempt = getMcpOAuthSignupAttempt( new URLSearchParams( query ).toString(), query );
	mount(
		<ChatGPTLoginButton mcpOAuthAttempt={ attempt } responseHandler={ response } />,
		query,
		{}
	);
	await waitFor( () => expect( response ).toHaveBeenCalled() );
	expect( steps() ).toEqual( [
		event( 'chatgpt', 'provider_return', 'returned' ),
		event( 'chatgpt', 'exchange', 'success' ),
	] );
} );

const popup = () => ( {
	translate: ( text ) => text,
	responseHandler: vi.fn(),
	recordTracksEvent: vi.fn(),
	showErrorNotice: vi.fn(),
	uxMode: 'popup',
	currentQuery: getMcpOAuthQuery(),
	isLogin: true,
} );

test( 'records Google popup launch, response and exchange in order', async () => {
	const props = popup();
	wpcomRequest.mockResolvedValue( { nonce: 'fixture' } );
	const initCodeClient = ( { callback: respond } ) => ( {
		requestCode: () => respond( { code: 'synthetic', state: 'fixture' } ),
	} );
	vi.stubGlobal( 'google', { accounts: { oauth2: { initCodeClient } } } );
	render( <GoogleSocialButton { ...props } /> );
	fireEvent.click( screen.getByRole( 'button' ) );
	await waitFor( () => expect( props.responseHandler ).toHaveBeenCalled() );
	expect( steps() ).toEqual( [
		event( 'google', 'provider_handoff', 'started', 'manual' ),
		event( 'google', 'provider_return', 'returned', 'manual' ),
		event( 'google', 'exchange', 'success', 'manual' ),
	] );
} );

// A second live connection in the same tab.
function getOtherMcpOAuthQuery() {
	const redirectTo = getMcpOAuthQuery().redirect_to.replace(
		attemptProperties.attempt_id,
		'b'.repeat( 32 )
	);
	const query = { redirect_to: redirectTo };
	captureMcpOAuthLogin( {
		query,
		querystring: new URLSearchParams( query ).toString(),
		pathname: '/log-in',
		params: {},
	} );
	return query;
}

test.each( [
	[
		'keeps the login of a retry',
		getMcpOAuthQuery,
		[
			event( 'google', 'provider_handoff', 'started', 'manual' ),
			event( 'google', 'provider_handoff', 'started', 'manual' ),
			event( 'google', 'provider_return', 'returned', 'manual' ),
			event( 'google', 'exchange', 'success', 'manual' ),
		],
	],
	[
		'credits neither of two logins',
		getOtherMcpOAuthQuery,
		[ event( 'google', 'provider_handoff', 'started', 'manual' ) ],
	],
] )( 'a Google client reused after a failed setup %s', async ( _, getSecondQuery, expected ) => {
	const props = popup();
	const respond = [];
	const initCodeClient = ( { callback: answer } ) => ( {
		requestCode: () => respond.push( () => answer( { code: 'synthetic', state: 'fixture' } ) ),
	} );
	vi.stubGlobal( 'google', { accounts: { oauth2: { initCodeClient } } } );
	wpcomRequest.mockResolvedValueOnce( { nonce: 'fixture' } );
	const { rerender } = render( <GoogleSocialButton { ...props } /> );
	fireEvent.click( screen.getByRole( 'button' ) );
	await waitFor( () => expect( respond ).toHaveLength( 1 ) );

	wpcomRequest.mockRejectedValueOnce( new Error( 'offline' ) );
	const currentQuery = getSecondQuery();
	expect( getMcpOAuthLoginAttempt( currentQuery ) ).not.toBeNull();
	rerender( <GoogleSocialButton { ...props } currentQuery={ currentQuery } /> );
	fireEvent.click( screen.getByRole( 'button' ) );
	await waitFor( () => expect( respond ).toHaveLength( 2 ) );
	respond[ 0 ]();
	await waitFor( () => expect( props.responseHandler ).toHaveBeenCalled() );
	expect( steps() ).toEqual( expected );
} );

test( 'does not infer how an Apple redirect began from the return alone', () => {
	const props = popup();
	const response = { client_id: config( 'apple_oauth_client_id' ), state: 'fixture' };
	sessionStorage.setItem( 'siwa_state', response.state );
	render( <AppleLoginButton { ...props } uxMode="redirect" socialServiceResponse={ response } /> );
	expect( props.responseHandler ).toHaveBeenCalledOnce();
	expect( steps() ).toEqual( [ event( 'apple', 'provider_return', 'returned' ) ] );
} );

test.each( [ true, false ] )( 'Apple popup with a response: %s', ( returned ) => {
	const props = popup();
	requestExternalAccess.mockImplementation( ( url, respond ) =>
		respond( returned ? { keyring_id: 1 } : {} )
	);
	render( <AppleLoginButton { ...props } /> );
	fireEvent.click( screen.getByRole( 'button' ) );
	expect( props.responseHandler ).toHaveBeenCalledOnce();
	expect( steps() ).toEqual( [
		event( 'apple', 'provider_handoff', 'started', 'manual' ),
		...( returned ? [ event( 'apple', 'provider_return', 'returned', 'manual' ) ] : [] ),
	] );
} );
