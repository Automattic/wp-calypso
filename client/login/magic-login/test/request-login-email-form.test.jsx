/** @vitest-environment jsdom */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { vi } from 'vitest';
import { LoginContext } from 'calypso/login/login-context';
import { RequestLoginEmailForm } from '../request-login-email-form';
import { attemptProperties, getMcpOAuthQuery } from './fixtures/mcp-oauth-query';

describe( 'RequestLoginEmailForm connect-screen usage', () => {
	const baseProps = {
		sendEmailLogin: vi.fn(),
		hideMagicLoginRequestNotice: vi.fn(),
		translate: ( text ) => text,
		isGravPoweredClient: false,
		showCheckYourEmail: false,
		isFetching: false,
		emailRequested: false,
		requestError: null,
		isSubmitButtonDisabled: false,
		isSubmitButtonBusy: false,
	};

	const renderForm = ( props = {} ) => {
		return render(
			<LoginContext.Provider value={ { setHeaders: vi.fn() } }>
				<RequestLoginEmailForm { ...baseProps } { ...props } />
			</LoginContext.Provider>
		);
	};

	it( 'renders ConsentText when a ToS component is provided', () => {
		const { container } = renderForm( { tosComponent: <span>Custom ToS</span> } );

		expect( container.querySelector( '.connect-screen-consent-text' ) ).toBeInTheDocument();
		expect( screen.getByText( 'Custom ToS' ) ).toBeInTheDocument();
	} );

	it( 'does not render ConsentText when no ToS component is provided', () => {
		const { container } = renderForm();

		expect( container.querySelector( '.connect-screen-consent-text' ) ).not.toBeInTheDocument();
	} );

	it( 'disables the primary action when the input is empty', () => {
		renderForm( { userEmail: '' } );

		expect( screen.getByRole( 'button', { name: 'Send link' } ) ).toBeDisabled();
	} );

	it( 'enables submit action when input has a value', () => {
		renderForm( { userEmail: 'person@example.com' } );

		const submitButton = screen.getByRole( 'button', { name: 'Send link' } );
		expect( submitButton ).toBeEnabled();
		expect( submitButton ).toHaveAttribute( 'type', 'submit' );
	} );

	it( 'shows busy state on the primary action when submitting', () => {
		renderForm( { userEmail: 'person@example.com', isSubmitButtonBusy: true } );

		expect( screen.getByRole( 'button' ) ).toBeDisabled();
	} );

	it( 'passes the MCP attempt of the page along with the request', async () => {
		const sendEmailLogin = vi.fn();
		renderForm( {
			userEmail: 'person@example.com',
			currentQuery: getMcpOAuthQuery(),
			sendEmailLogin,
		} );

		await userEvent.click( screen.getByRole( 'button', { name: 'Send link' } ) );

		expect( sendEmailLogin.mock.calls[ 0 ][ 1 ].mcpOAuth ).toEqual( {
			attempt: expect.objectContaining( attemptProperties ),
			entry: 'manual',
		} );
	} );

	it( 'leaves a request outside MCP as it was', async () => {
		const sendEmailLogin = vi.fn();
		renderForm( { userEmail: 'person@example.com', currentQuery: {}, sendEmailLogin } );

		await userEvent.click( screen.getByRole( 'button', { name: 'Send link' } ) );

		expect( sendEmailLogin.mock.calls[ 0 ][ 1 ] ).not.toHaveProperty( 'mcpOAuth' );
	} );
} );
