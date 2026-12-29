/**
 * @vitest-environment jsdom
 */
import { recordTracksEvent } from '@automattic/calypso-analytics';
import { browserLocation } from '@automattic/calypso-url';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import ClaudeConnectReturn from 'calypso/blocks/login/claude-connect-return';
import {
	getMcpOAuthQuery,
	getRecordedSteps,
} from 'calypso/login/magic-login/test/fixtures/mcp-oauth-query';
import loginReducer from 'calypso/state/login/reducer';
import routeReducer from 'calypso/state/route/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';

vi.mock( '@automattic/calypso-analytics', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	getTrackingPrefs: () => ( { buckets: { analytics: true } } ),
	recordTracksEvent: vi.fn(),
} ) );

const mockExchange = vi.hoisted( () => vi.fn() );
vi.mock( 'calypso/components/social-buttons/exchange-social-auth-code', () => ( {
	exchangeSocialAuthCode: () => mockExchange(),
} ) );

const mockConnect = vi.hoisted( () => vi.fn() );
vi.mock( 'calypso/state/login/actions/connect-social-user', () => ( {
	connectSocialUser: () => () => mockConnect(),
} ) );

const START_URL = 'https://example.com/start';
const DESTINATION = 'https://example.com/consent';

const steps = () =>
	getRecordedSteps( vi.mocked( recordTracksEvent ) ).map(
		( { step, result, method, path, entry, reason } ) => {
			expect( { method, path } ).toEqual( { method: 'claude', path: 'linking' } );
			return [ step, result, reason ?? entry ];
		}
	);

const renderReturn = ( { query = getMcpOAuthQuery(), code = 'CODE' } = {} ) =>
	renderWithProvider(
		<ClaudeConnectReturn
			code={ code }
			state="STATE"
			redirectTo={ DESTINATION }
			startUrl={ START_URL }
		/>,
		{
			reducers: { login: loginReducer, route: routeReducer },
			initialState: { route: { query: { current: query } } },
		}
	);

describe( 'ClaudeConnectReturn MCP OAuth steps', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
		mockExchange.mockResolvedValue( { service: 'claude', access_token: 'GRANT' } );
		mockConnect.mockResolvedValue( undefined );
	} );

	afterEach( () => {
		vi.restoreAllMocks();
		window.sessionStorage.clear();
	} );

	test( 'records a completed connection once', async () => {
		renderReturn();

		await waitFor( () => expect( browserLocation.assign ).toHaveBeenCalledWith( DESTINATION ) );
		expect( steps() ).toEqual( [
			[ 'provider_return', 'returned', 'unknown' ],
			[ 'exchange', 'success', 'unknown' ],
			[ 'link', 'started', 'unknown' ],
			[ 'link', 'success', 'unknown' ],
		] );
	} );

	test( 'keeps a failed exchange apart from a failed connection', async () => {
		mockExchange.mockRejectedValue( { code: 'invalid_auth_code', message: 'Raw message' } );
		renderReturn();

		await screen.findByRole( 'button', { name: 'Try again' } );
		expect( mockConnect ).not.toHaveBeenCalled();
		// `link_choice` is recorded by an effect that can run after the button appears.
		await waitFor( () =>
			expect( steps() ).toEqual( [
				[ 'provider_return', 'returned', 'unknown' ],
				[ 'exchange', 'failure', 'exchange_failed' ],
				[ 'link_choice', 'shown', 'unknown' ],
			] )
		);
	} );

	test( 'records a failed connection and the choice to go on without it', async () => {
		mockConnect.mockRejectedValue( { code: 'already_connected', message: 'Raw message' } );
		renderReturn();

		await userEvent.click(
			await screen.findByRole( 'button', { name: 'Continue without connecting' } )
		);

		expect( browserLocation.assign ).toHaveBeenCalledExactlyOnceWith( DESTINATION );
		expect( steps() ).toEqual( [
			[ 'provider_return', 'returned', 'unknown' ],
			[ 'exchange', 'success', 'unknown' ],
			[ 'link', 'started', 'unknown' ],
			[ 'link', 'failure', 'link_failed' ],
			[ 'link_choice', 'shown', 'unknown' ],
			[ 'link_choice', 'cancel', 'unknown' ],
		] );
	} );

	test( 'records a return without a code as a failure, then the retry', async () => {
		renderReturn( { code: null } );

		await userEvent.click( screen.getByRole( 'button', { name: 'Try again' } ) );

		expect( mockExchange ).not.toHaveBeenCalled();
		expect( browserLocation.assign ).toHaveBeenCalledExactlyOnceWith( START_URL );
		expect( steps() ).toEqual( [
			[ 'provider_return', 'failure', 'unknown' ],
			[ 'link_choice', 'shown', 'unknown' ],
			[ 'link_choice', 'selected', 'unknown' ],
			[ 'provider_handoff', 'started', 'manual' ],
		] );
	} );

	test( 'connects without recording steps outside MCP', async () => {
		renderReturn( { query: {} } );

		await waitFor( () => expect( browserLocation.assign ).toHaveBeenCalledWith( DESTINATION ) );
		expect( mockConnect ).toHaveBeenCalledTimes( 1 );
		expect( steps() ).toEqual( [] );
	} );
} );
