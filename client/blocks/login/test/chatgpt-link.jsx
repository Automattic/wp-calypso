/**
 * @vitest-environment jsdom
 */
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { applyMiddleware, createStore } from 'redux';
import { thunk } from 'redux-thunk';
import { vi } from 'vitest';
import SocialConnectPrompt from 'calypso/blocks/login/social-connect-prompt';
import {
	getSocialServiceLabel,
	isAutoConnectSocialLinkingService,
	isFocusedSocialLinkingService,
	isSocialGrantInvalidError,
} from 'calypso/blocks/login/utils/focused-social-linking';
import {
	PENDING_SOCIAL_LINK_KEY,
	setUpPendingSocialLink,
} from 'calypso/blocks/login/utils/pending-social-link';
import { SOCIAL_LOGIN_REQUEST_FAILURE } from 'calypso/state/action-types';
import loginReducer from 'calypso/state/login/reducer';
import noticesReducer from 'calypso/state/notices/reducer';
import initialReducer from 'calypso/state/reducer';
import { setRoute } from 'calypso/state/route/actions';
import routeReducer from 'calypso/state/route/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';

const mockFlags = vi.hoisted( () => ( { claude: true, chatgpt: true } ) );
vi.mock( '@automattic/calypso-config', async ( importOriginal ) => {
	const actual = await importOriginal();
	const isEnabled = ( flag ) => {
		if ( flag === 'sign-in-with-claude' ) {
			return mockFlags.claude;
		}
		if ( flag === 'sign-in-with-chatgpt' ) {
			return mockFlags.chatgpt;
		}
		return actual.isEnabled( flag );
	};
	const mocked = Object.assign( ( key ) => actual.default( key ), actual.default, { isEnabled } );
	return { ...actual, default: mocked, isEnabled };
} );

const mockRecordTracksEvent = vi.hoisted( () => vi.fn() );
vi.mock( 'calypso/state/analytics/actions', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	recordTracksEventWithClientId: ( ...args ) => {
		mockRecordTracksEvent( ...args );
		return { type: 'TEST_TRACKS' };
	},
} ) );

const mockWpcomPost = vi.hoisted( () => vi.fn() );
vi.mock( 'calypso/lib/wp', () => ( {
	default: { req: { post: ( ...args ) => mockWpcomPost( ...args ) } },
} ) );

const LINK_EMAIL = 'person@example.test';

function createLoginStore() {
	const reducer = initialReducer
		.addReducer( [ 'login' ], loginReducer )
		.addReducer( [ 'route' ], routeReducer )
		.addReducer( [ 'notices' ], noticesReducer );
	const store = createStore( reducer, {}, applyMiddleware( thunk ) );

	act( () => {
		store.dispatch( setRoute( '/log-in/social-connect', {} ) );
	} );

	return store;
}

function userExists( store, service ) {
	act( () => {
		store.dispatch( {
			type: SOCIAL_LOGIN_REQUEST_FAILURE,
			error: { code: 'user_exists', email: LINK_EMAIL, message: 'exists' },
			authInfo: { service, access_token: 'GRANT' },
		} );
	} );
}

describe( 'ChatGPT account link', () => {
	beforeEach( () => {
		mockFlags.claude = true;
		mockFlags.chatgpt = true;
		mockWpcomPost.mockReset();
		mockWpcomPost.mockResolvedValue( {} );
		mockRecordTracksEvent.mockReset();
	} );

	afterEach( () => {
		window.sessionStorage.clear();
	} );

	test( 'names the service ChatGPT and leaves other labels as before', () => {
		expect( getSocialServiceLabel( 'chatgpt' ) ).toBe( 'ChatGPT' );
		expect( getSocialServiceLabel( 'claude' ) ).toBe( 'Claude' );
		expect( getSocialServiceLabel( 'google' ) ).toBe( 'Google' );
	} );

	test( 'gives ChatGPT the focused link screen only while its flag is on', () => {
		expect( isFocusedSocialLinkingService( 'chatgpt' ) ).toBe( true );
		expect( isAutoConnectSocialLinkingService( 'chatgpt' ) ).toBe( false );
		expect( isAutoConnectSocialLinkingService( 'claude' ) ).toBe( true );

		mockFlags.chatgpt = false;

		expect( isFocusedSocialLinkingService( 'chatgpt' ) ).toBe( false );
	} );

	test.each( [ 'grant_invalid', 'claude_grant_invalid' ] )(
		'treats %s as a spent grant',
		( code ) => {
			expect( isSocialGrantInvalidError( code ) ).toBe( true );
		}
	);

	test( 'waits for an explicit Connect before linking ChatGPT', async () => {
		const store = createLoginStore();
		userExists( store, 'chatgpt' );
		const onSuccess = vi.fn();

		renderWithProvider( <SocialConnectPrompt onSuccess={ onSuccess } />, { store } );

		expect(
			screen.getByText( /Connect your WordPress.com account to the ChatGPT account/ )
		).toBeVisible();
		expect( mockWpcomPost ).not.toHaveBeenCalledWith(
			'/me/social-login/connect',
			expect.anything()
		);

		await userEvent.click( screen.getByRole( 'button', { name: 'Connect' } ) );

		await waitFor( () => expect( onSuccess ).toHaveBeenCalledTimes( 1 ) );
		expect( mockWpcomPost ).toHaveBeenCalledWith(
			'/me/social-login/connect',
			expect.objectContaining( {
				service: 'chatgpt',
				access_token: 'GRANT',
			} )
		);
		expect( mockRecordTracksEvent ).toHaveBeenCalledWith( 'calypso_login_social_connect_success', {
			social_account_type: 'chatgpt',
		} );
	} );

	test( 'still connects Claude without a click after the ownership proof', async () => {
		const store = createLoginStore();
		userExists( store, 'claude' );
		const onSuccess = vi.fn();

		renderWithProvider( <SocialConnectPrompt onSuccess={ onSuccess } />, { store } );

		await waitFor( () => expect( onSuccess ).toHaveBeenCalledTimes( 1 ) );
		expect( mockWpcomPost ).toHaveBeenCalledWith(
			'/me/social-login/connect',
			expect.objectContaining( { service: 'claude', access_token: 'GRANT' } )
		);
	} );

	test( 'drops the stored link on grant_invalid and keeps the server message out of Tracks', async () => {
		const store = createLoginStore();
		setUpPendingSocialLink( store, '/log-in' );
		userExists( store, 'chatgpt' );
		expect( window.sessionStorage.getItem( PENDING_SOCIAL_LINK_KEY ) ).not.toBeNull();
		mockWpcomPost.mockImplementation( async ( path ) => {
			if ( path === '/me/social-login/connect' ) {
				const error = new Error( 'SERVER-MESSAGE' );
				error.error = 'grant_invalid';
				throw error;
			}
			return {};
		} );

		renderWithProvider( <SocialConnectPrompt onSuccess={ vi.fn() } />, { store } );
		await userEvent.click( screen.getByRole( 'button', { name: 'Connect' } ) );

		await waitFor( () =>
			expect( window.sessionStorage.getItem( PENDING_SOCIAL_LINK_KEY ) ).toBeNull()
		);
		expect( mockRecordTracksEvent ).toHaveBeenCalledWith( 'calypso_login_social_connect_failure', {
			social_account_type: 'chatgpt',
			error_code: 'grant_invalid',
		} );
		expect( JSON.stringify( mockRecordTracksEvent.mock.calls ) ).not.toMatch(
			/SERVER-MESSAGE|GRANT/
		);
	} );
} );
