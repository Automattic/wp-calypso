/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import { defaultUser, render } from '../../../../../../test-utils';
import SecurityQrLoginScreen from '../index';

describe( '<SecurityQrLoginScreen>', () => {
	test( 'lets people with a verified email generate a code', () => {
		render( <SecurityQrLoginScreen /> );

		expect( screen.queryByText( 'Verify your email' ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'button', { name: 'Generate code' } ) ).toBeEnabled();
	} );

	describe( 'notices', () => {
		test( 'asks people to verify their email before they can generate a code', () => {
			render( <SecurityQrLoginScreen />, { user: { ...defaultUser, email_verified: false } } );

			expect( screen.getByText( 'Verify your email' ) ).toBeVisible();
			expect( screen.getByRole( 'button', { name: 'Generate code' } ) ).toBeDisabled();
		} );
	} );
} );
