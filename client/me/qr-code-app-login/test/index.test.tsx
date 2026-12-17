/**
 * @vitest-environment jsdom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { Provider as ReduxProvider } from 'react-redux';
import { combineReducers } from 'redux';
import { vi } from 'vitest';
import { createReduxStore } from 'calypso/state/create-store';
import { fetchCurrentUser } from 'calypso/state/current-user/actions';
import currentUser from 'calypso/state/current-user/reducer';
import QRCodeAppLoginPage from '../index';

vi.mock( 'calypso/blocks/qr-code-app-login', () => ( {
	default: ( { disabled }: { disabled?: boolean } ) => (
		<button disabled={ disabled }>Generate code</button>
	),
} ) );
vi.mock( 'calypso/lib/analytics/page-view-tracker', () => ( { default: () => null } ) );
vi.mock( 'calypso/components/data/document-head', () => ( { default: () => null } ) );
vi.mock( 'calypso/components/navigation-header', () => ( { default: () => null } ) );
vi.mock( 'calypso/state/current-user/actions', () => ( {
	fetchCurrentUser: vi.fn( () => ( { type: 'TEST_FETCH_CURRENT_USER' } ) ),
} ) );

const NOTICE = 'You need to verify your email address before you can sign in with a QR code.';

function renderPage( emailVerified: boolean ) {
	const store = createReduxStore(
		{ currentUser: { user: { email: 'user@example.com', email_verified: emailVerified } } },
		combineReducers( { currentUser } )
	);
	return render(
		<ReduxProvider store={ store }>
			<QRCodeAppLoginPage />
		</ReduxProvider>
	);
}

describe( 'QRCodeAppLoginPage', () => {
	beforeEach( () => {
		vi.clearAllMocks();
	} );

	it( 'leaves the flow enabled and shows no notice when the email is verified', () => {
		renderPage( true );

		expect( screen.getByRole( 'button', { name: 'Generate code' } ) ).toBeEnabled();
		expect( screen.queryByText( NOTICE ) ).toBeNull();

		fireEvent.focus( window );
		expect( fetchCurrentUser ).not.toHaveBeenCalled();
	} );

	it( 'disables the flow and offers to resend the email when the email is unverified', () => {
		renderPage( false );

		expect( screen.getByRole( 'button', { name: 'Generate code' } ) ).toBeDisabled();
		expect( screen.getByText( NOTICE ) ).toBeVisible();
		expect( screen.getByText( 'Resend Email' ) ).toBeVisible();
	} );

	it( 'refreshes the current user when the window regains focus while unverified', () => {
		renderPage( false );

		fireEvent.focus( window );

		expect( fetchCurrentUser ).toHaveBeenCalledTimes( 1 );
	} );
} );
