/**
 * @vitest-environment jsdom
 */
import { recordTracksEvent } from '@automattic/calypso-analytics';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { applyMiddleware, combineReducers, createStore } from 'redux';
import { thunk } from 'redux-thunk';
import { vi } from 'vitest';
import SecurityKeyForm from 'calypso/blocks/login/two-factor-authentication/security-key-form';
import TwoFactorContent from 'calypso/blocks/login/two-factor-authentication/two-factor-content';
import {
	getMcpOAuthQuery,
	getRecordedSteps,
} from 'calypso/login/magic-login/test/fixtures/mcp-oauth-query';
import loginReducer from 'calypso/state/login/reducer';
import { setRoute } from 'calypso/state/route/actions';
import routeReducer from 'calypso/state/route/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';

const mockLoginUserWithSecurityKey = vi.fn();

vi.mock( '@automattic/calypso-analytics', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	getTrackingPrefs: () => ( { buckets: { analytics: true } } ),
	recordTracksEvent: vi.fn(),
} ) );

// Mocking the leaf module also mocks what `calypso/state/login/actions` re-exports,
// which is what the form imports. The thunk lets the form await the result.
vi.mock( 'calypso/state/login/actions/login-user-with-security-key', () => ( {
	loginUserWithSecurityKey: () => () => mockLoginUserWithSecurityKey(),
} ) );

const renderForm = ( query = {} ) =>
	renderWithProvider(
		<SecurityKeyForm onSuccess={ () => {} } switchTwoFactorAuthType={ () => {} } />,
		{
			reducers: { login: loginReducer, route: routeReducer },
			initialState: { route: { query: { current: query } } },
		}
	);

const getContinueButton = () =>
	screen.getByRole( 'button', { name: 'Continue with security key' } );

/**
 * The form starts a ceremony on mount. Wait until it has settled back to the idle
 * help text, which it shows whether the button ends up enabled or not.
 */
const waitForCeremonyToFail = () =>
	waitFor( () =>
		expect( screen.getByText( 'Use your security key to finish logging in.' ) ).toBeVisible()
	);

describe( 'SecurityKeyForm', () => {
	beforeEach( () => {
		vi.clearAllMocks();
	} );

	describe( 'when the two-step nonce has expired', () => {
		beforeEach( () => {
			mockLoginUserWithSecurityKey.mockRejectedValue( { code: 'invalid_two_step_nonce' } );
		} );

		test( 'stops offering a retry', async () => {
			renderForm();
			await waitForCeremonyToFail();

			expect( getContinueButton() ).toHaveAttribute( 'aria-disabled', 'true' );
			expect( screen.queryByText( 'Waiting for security key' ) ).not.toBeInTheDocument();
		} );

		test( 'does not start another ceremony when the button is clicked', async () => {
			renderForm();
			await waitForCeremonyToFail();

			await userEvent.click( getContinueButton() );

			expect( mockLoginUserWithSecurityKey ).toHaveBeenCalledTimes( 1 );
		} );
	} );

	describe( 'when the ceremony fails for another reason', () => {
		beforeEach( () => {
			mockLoginUserWithSecurityKey.mockRejectedValue( { code: 'NotAllowedError' } );
		} );

		test( 'lets the user try again', async () => {
			renderForm();
			await waitForCeremonyToFail();

			expect( getContinueButton() ).not.toHaveAttribute( 'aria-disabled', 'true' );

			await userEvent.click( getContinueButton() );

			expect( mockLoginUserWithSecurityKey ).toHaveBeenCalledTimes( 2 );
		} );
	} );

	test.each( [
		[
			'records the prompt, its failure and a retry',
			getMcpOAuthQuery,
			[
				{ result: 'started', entry: 'auto' },
				{ result: 'failure', entry: 'unknown', reason: 'other' },
				{ result: 'started', entry: 'manual' },
				{ result: 'failure', entry: 'unknown', reason: 'other' },
			],
		],
		[ 'records nothing outside MCP', () => ( {} ), [] ],
	] )( '%s', async ( _, getQuery, events ) => {
		mockLoginUserWithSecurityKey.mockRejectedValue( { code: 'NotAllowedError' } );
		renderForm( getQuery() );

		await waitForCeremonyToFail();
		await userEvent.click( getContinueButton() );
		await waitForCeremonyToFail();

		expect( getRecordedSteps( vi.mocked( recordTracksEvent ) ) ).toEqual(
			events.map( ( event ) => ( {
				step: 'two_factor',
				method: 'other',
				path: 'unknown',
				...event,
			} ) )
		);
	} );

	describe( 'a late answer', () => {
		function renderPending( { onSuccess = vi.fn() } = {} ) {
			const settle = {};
			mockLoginUserWithSecurityKey.mockReturnValue(
				new Promise( ( resolve, reject ) => Object.assign( settle, { resolve, reject } ) )
			);
			const query = getMcpOAuthQuery();
			const store = createStore(
				combineReducers( { login: loginReducer, route: routeReducer } ),
				{ route: { query: { current: query, initial: query } } },
				applyMiddleware( thunk )
			);
			const form = ( path ) => (
				<TwoFactorContent
					handleValid2FACode={ onSuccess }
					isBrowserSupported
					mcpOAuthPath={ path }
					rebootAfterLogin={ () => {} }
					switchTwoFactorAuthType={ () => {} }
					twoFactorAuthType="webauthn"
				/>
			);
			const view = renderWithProvider( form( 'linking' ), { store } );
			return { ...view, form, onSuccess, settle, store };
		}
		const steps = () => getRecordedSteps( vi.mocked( recordTracksEvent ) );
		const started = {
			step: 'two_factor',
			method: 'other',
			path: 'linking',
			result: 'started',
			entry: 'auto',
		};

		test( 'keeps the path that the check started with', async () => {
			const { form, rerender, settle } = renderPending();
			rerender( form( undefined ) );
			await act( async () => settle.reject( { code: 'NotAllowedError' } ) );

			expect( steps() ).toEqual( [
				started,
				{ ...started, result: 'failure', entry: 'unknown', reason: 'other' },
			] );
		} );

		test( 'is not credited to a newer login route', async () => {
			const { settle, store } = renderPending();
			act( () => {
				store.dispatch( setRoute( '/log-in', getMcpOAuthQuery() ) );
			} );
			await act( async () => settle.reject( { code: 'NotAllowedError' } ) );

			expect( steps() ).toEqual( [ started ] );
		} );

		test( 'is not recorded once the form is gone', async () => {
			const { settle, unmount } = renderPending();
			unmount();
			await act( async () => settle.reject( { code: 'NotAllowedError' } ) );

			expect( steps() ).toEqual( [ started ] );
		} );

		test( 'still finishes the login when it succeeds', async () => {
			const { onSuccess, settle, unmount } = renderPending();
			unmount();
			await act( async () => settle.resolve() );

			expect( onSuccess ).toHaveBeenCalledTimes( 1 );
		} );
	} );
} );
