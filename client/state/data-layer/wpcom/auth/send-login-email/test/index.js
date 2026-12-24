/** @vitest-environment jsdom */
import { recordTracksEvent } from '@automattic/calypso-analytics';
import { extendAction } from '@automattic/state-utils';
import { vi } from 'vitest';
import {
	getMcpOAuthQuery,
	getRecordedSteps,
} from 'calypso/login/magic-login/test/fixtures/mcp-oauth-query';
import { getMcpOAuthLoginAttempt } from 'calypso/login/mcp-oauth-context';
import { LOGIN_EMAIL_SEND, WPCOM_HTTP_REQUEST } from 'calypso/state/action-types';
import { sendEmailLogin } from 'calypso/state/auth/actions';
import { getHandlers } from 'calypso/state/data-layer/handler-registry';
import { failureMeta, successMeta } from 'calypso/state/data-layer/wpcom-http';
import { wasLinkRequested } from 'calypso/state/login/magic-login/requested-links';
import { onSuccess, sendLoginEmail } from '../';

vi.mock( '@automattic/calypso-analytics', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	getTrackingPrefs: () => ( { buckets: { analytics: true } } ),
	recordTracksEvent: vi.fn(),
} ) );

describe( 'send-login-email remembered links', () => {
	const email = 'user@example.com';

	beforeEach( () => {
		window.localStorage.clear();
	} );

	it( 'remembers a link once it is sent, not when it is requested', () => {
		sendLoginEmail( { email, tokenType: 'link' } );
		expect( wasLinkRequested( email ) ).toBe( false );

		onSuccess( { email, tokenType: 'link' } );
		expect( wasLinkRequested( email ) ).toBe( true );
	} );

	it( 'does not remember a code request', () => {
		onSuccess( { email, tokenType: 'code' } );

		expect( wasLinkRequested( email ) ).toBe( false );
	} );
} );

describe( 'send-login-email MCP OAuth steps', () => {
	const email = 'user@example.com';

	beforeEach( () => {
		vi.mocked( recordTracksEvent ).mockClear();
		window.localStorage.clear();
	} );

	// Sends the request and returns it, then answers it with the action it carries.
	function send( options, meta ) {
		const dispatch = vi.fn();
		const [ handler ] = getHandlers( LOGIN_EMAIL_SEND );
		handler( { dispatch }, sendEmailLogin( email, { loginFormFlow: true, ...options } ) );
		const request = dispatch.mock.calls
			.flat( Infinity )
			.find( ( { type } ) => type === WPCOM_HTTP_REQUEST );
		handler( { dispatch }, extendAction( request.onSuccess, meta ) );
		return request;
	}

	function getMcpOAuth( entry, path ) {
		return {
			attempt: getMcpOAuthLoginAttempt( getMcpOAuthQuery() ),
			entry,
			...( path && { path } ),
		};
	}

	it.each( [
		[ 'new', { new_user: true } ],
		[ 'existing', { new_user: false } ],
		[ 'unknown', {} ],
	] )( 'records a sent link with an account path of %s', ( path, response ) => {
		const request = send( { mcpOAuth: getMcpOAuth( 'auto' ) }, successMeta( response ) );

		const step = { step: 'email_request', method: 'email_link', entry: 'auto' };
		expect( getRecordedSteps( vi.mocked( recordTracksEvent ) ) ).toEqual( [
			{ ...step, result: 'started', path: 'unknown' },
			{ ...step, result: 'success', path },
		] );
		expect( JSON.stringify( request.body ) ).not.toContain( 'mcpOAuth' );
	} );

	it( 'records a code that could not be sent, without the error', () => {
		send(
			{ tokenType: 'code', mcpOAuth: getMcpOAuth( 'manual' ) },
			failureMeta( { error: 'invalid_email', message: `No account for ${ email }` } )
		);

		const step = { step: 'email_request', method: 'email_code', entry: 'manual', path: 'unknown' };
		expect( getRecordedSteps( vi.mocked( recordTracksEvent ) ) ).toEqual( [
			{ ...step, result: 'started' },
			{ ...step, result: 'failure' },
		] );
	} );

	it.each( [
		[ 'an existing account', 'success', successMeta( { new_user: false } ) ],
		[ 'a new account', 'success', successMeta( { new_user: true } ) ],
		[ 'an unknown account', 'success', successMeta( {} ) ],
		[ 'a failed request', 'failure', failureMeta( { error: 'fixture' } ) ],
	] )( 'keeps the linking path for %s', ( _, result, meta ) => {
		send( { tokenType: 'code', mcpOAuth: getMcpOAuth( 'manual', 'linking' ) }, meta );

		const step = {
			step: 'email_request',
			method: 'email_code',
			entry: 'manual',
			path: 'linking',
		};
		expect( getRecordedSteps( vi.mocked( recordTracksEvent ) ) ).toEqual( [
			{ ...step, result: 'started' },
			{ ...step, result },
		] );
	} );

	it( 'records nothing for a login outside MCP', () => {
		send( {}, successMeta( { new_user: true } ) );

		expect( getRecordedSteps( vi.mocked( recordTracksEvent ) ) ).toEqual( [] );
	} );
} );
