/**
 * @vitest-environment jsdom
 */
import { recordTracksEvent } from '@automattic/calypso-analytics';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { applyMiddleware, combineReducers, createStore } from 'redux';
import { thunk } from 'redux-thunk';
import { vi } from 'vitest';
import TwoFactorContent from 'calypso/blocks/login/two-factor-authentication/two-factor-content';
import VerificationCodeForm from 'calypso/blocks/login/two-factor-authentication/verification-code-form';
import {
	getMcpOAuthQuery,
	getRecordedSteps,
} from 'calypso/login/magic-login/test/fixtures/mcp-oauth-query';
import loginReducer from 'calypso/state/login/reducer';
import { setRoute } from 'calypso/state/route/actions';
import routeReducer from 'calypso/state/route/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';

const mockRecordTracksEvent = vi.fn();
const mockLoginRejection = vi.fn();

vi.mock( '@automattic/calypso-analytics', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	getTrackingPrefs: () => ( { buckets: { analytics: true } } ),
	recordTracksEvent: vi.fn(),
} ) );

// Mocking the leaf module also mocks what `calypso/state/login/actions` re-exports,
// which is what the form imports. The thunk lets the form await a rejection.
vi.mock( 'calypso/state/login/actions/login-user-with-two-factor-verification-code', () => ( {
	loginUserWithTwoFactorVerificationCode: () => () => mockLoginRejection(),
} ) );

vi.mock( 'calypso/state/analytics/actions', async () => ( {
	...( await vi.importActual( 'calypso/state/analytics/actions' ) ),
	recordTracksEventWithClientId: ( ...args ) => {
		mockRecordTracksEvent( ...args );
		return { type: 'TEST_RECORD_TRACKS_EVENT' };
	},
} ) );

const NONCE_MESSAGE = 'Your session has expired. Please log in again.';

const renderForm = ( query = {} ) =>
	renderWithProvider(
		<VerificationCodeForm
			onSuccess={ () => {} }
			switchTwoFactorAuthType={ () => {} }
			twoFactorAuthType="authenticator"
		/>,
		{
			reducers: { login: loginReducer, route: routeReducer },
			initialState: { route: { query: { current: query } } },
		}
	);

/**
 * Fills in a code and submits, then waits for the rejection to be handled.
 */
const submitCode = async () => {
	await userEvent.type( screen.getByLabelText( 'Verification code' ), '123456' );
	await userEvent.click( screen.getByRole( 'button', { name: 'Continue' } ) );

	await waitFor( () =>
		expect( mockRecordTracksEvent ).toHaveBeenCalledWith(
			'calypso_login_two_factor_verification_code_failure',
			expect.anything()
		)
	);
};

describe( 'VerificationCodeForm', () => {
	beforeEach( () => {
		vi.clearAllMocks();
	} );

	describe( 'when the two-step nonce has expired', () => {
		beforeEach( () => {
			mockLoginRejection.mockRejectedValue( {
				code: 'invalid_two_step_nonce',
				message: NONCE_MESSAGE,
				field: 'global',
			} );
		} );

		test( 'leaves the code input disabled so it cannot be retried', async () => {
			renderForm();

			await submitCode();

			expect( screen.getByLabelText( 'Verification code' ) ).toBeDisabled();
			// The submit button is `accessibleWhenDisabled`, so it stays focusable and
			// reports its state through aria-disabled instead of the disabled attribute.
			expect( screen.getByRole( 'button', { name: 'Continue' } ) ).toHaveAttribute(
				'aria-disabled',
				'true'
			);
		} );

		test( 'does not repeat the server message', async () => {
			renderForm();

			await submitCode();

			// The error carries the `global` field, so ErrorNotice already shows this
			// message above the card. A second copy under the input read as two
			// notices with the whole card between them.
			expect( screen.queryByText( NONCE_MESSAGE ) ).not.toBeInTheDocument();
		} );

		test( 'adds no second back-to-login link', async () => {
			renderForm();

			await submitCode();

			// The login footer already links back to /log-in on every two-factor step.
			expect( screen.queryByRole( 'link', { name: /back to login/i } ) ).not.toBeInTheDocument();
		} );

		test( 'still records the failure event with the code and message', async () => {
			renderForm();

			await submitCode();

			expect( mockRecordTracksEvent ).toHaveBeenCalledWith(
				'calypso_login_two_factor_verification_code_failure',
				{ error_code: 'invalid_two_step_nonce', error_message: NONCE_MESSAGE }
			);
		} );
	} );

	describe( 'when the code itself is wrong', () => {
		beforeEach( () => {
			mockLoginRejection.mockRejectedValue( {
				code: 'invalid_two_step_code',
				message: 'That code is not valid.',
				field: 'twoStepCode',
			} );
		} );

		test( 're-enables the form for another attempt', async () => {
			renderForm();

			await submitCode();

			expect( screen.getByLabelText( 'Verification code' ) ).toBeEnabled();
			expect( screen.getByRole( 'button', { name: 'Continue' } ) ).not.toHaveAttribute(
				'aria-disabled',
				'true'
			);
		} );

		test( 'still records the failure event with the code and message', async () => {
			renderForm();

			await submitCode();

			expect( mockRecordTracksEvent ).toHaveBeenCalledWith(
				'calypso_login_two_factor_verification_code_failure',
				{ error_code: 'invalid_two_step_code', error_message: 'That code is not valid.' }
			);
		} );
	} );

	// `network_error` is what the login helpers report when no answer came back.
	test.each( [
		{ code: 'network_error', message: 'Failed to fetch' },
		{ code: 'invalid_two_step_nonce', message: NONCE_MESSAGE },
		{ message: 'Oops' },
	] )( 'does not call the code wrong without a verdict from the server: %o', async ( error ) => {
		vi.mocked( recordTracksEvent ).mockClear();
		mockLoginRejection.mockRejectedValue( error );
		renderForm( getMcpOAuthQuery() );

		await submitCode();

		expect( getRecordedSteps( vi.mocked( recordTracksEvent ) ).at( -1 ) ).toMatchObject( {
			step: 'two_factor',
			result: 'failure',
			reason: 'other',
		} );
	} );

	test.each( [
		[
			'records a submitted code and its rejection',
			getMcpOAuthQuery,
			[
				{ result: 'started', entry: 'manual' },
				{ result: 'failure', entry: 'unknown', reason: 'verification_failed' },
			],
		],
		[ 'records nothing outside MCP', () => ( {} ), [] ],
	] )( '%s', async ( _, getQuery, events ) => {
		mockLoginRejection.mockRejectedValue( { code: 'invalid_two_step_code', message: 'Wrong.' } );
		renderForm( getQuery() );

		await submitCode();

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
		beforeEach( () => {
			vi.mocked( recordTracksEvent ).mockClear();
		} );

		function renderPending( { onSuccess = vi.fn() } = {} ) {
			const settle = {};
			mockLoginRejection.mockReturnValue(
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
					twoFactorAuthType="authenticator"
				/>
			);
			const view = renderWithProvider( form( 'linking' ), { store } );
			return { ...view, form, onSuccess, settle, store };
		}
		const startCode = async () => {
			await userEvent.type( screen.getByLabelText( 'Verification code' ), '123456' );
			await userEvent.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		};
		const steps = () => getRecordedSteps( vi.mocked( recordTracksEvent ) );
		const started = {
			step: 'two_factor',
			method: 'other',
			path: 'linking',
			result: 'started',
			entry: 'manual',
		};

		test( 'keeps the path that the check started with', async () => {
			const { form, rerender, settle } = renderPending();
			await startCode();
			rerender( form( undefined ) );
			await act( async () => settle.reject( { code: 'invalid_two_step_code' } ) );

			expect( steps() ).toEqual( [
				started,
				{ ...started, result: 'failure', entry: 'unknown', reason: 'verification_failed' },
			] );
		} );

		test( 'is not credited to a newer login route', async () => {
			const { settle, store } = renderPending();
			await startCode();
			act( () => {
				store.dispatch( setRoute( '/log-in', getMcpOAuthQuery() ) );
			} );
			await act( async () => settle.reject( { code: 'invalid_two_step_code' } ) );

			expect( steps() ).toEqual( [ started ] );
		} );

		test( 'is not recorded once the form is gone', async () => {
			const { settle, unmount } = renderPending();
			await startCode();
			unmount();
			await act( async () => settle.reject( { code: 'invalid_two_step_code' } ) );

			expect( steps() ).toEqual( [ started ] );
		} );

		test( 'still finishes the login when it succeeds', async () => {
			const { onSuccess, settle, unmount } = renderPending();
			await startCode();
			unmount();
			await act( async () => settle.resolve() );

			expect( onSuccess ).toHaveBeenCalledTimes( 1 );
		} );
	} );
} );
