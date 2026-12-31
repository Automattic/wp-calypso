/**
 * @vitest-environment jsdom
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { SocialLinkConfirm } from 'calypso/blocks/login/social-link-confirm';

const getProps = ( overrides = {} ) => ( {
	service: 'claude',
	email: 'existing@example.com',
	redirectTo: '',
	canUsePassword: false,
	password: '',
	challenge: <div data-testid="blackbox-challenge" />,
	onPasswordChange: vi.fn(),
	onPasswordSubmit: vi.fn(),
	onCodeVerified: vi.fn(),
	onUseDifferentAccount: vi.fn(),
	sendEmailLogin: vi.fn(),
	resetMagicLoginRequestForm: vi.fn(),
	recordTracksEvent: vi.fn(),
	...overrides,
} );

describe( 'SocialLinkConfirm', () => {
	test( 'shows the challenge before the account lookup offers a password', () => {
		render( <SocialLinkConfirm { ...getProps() } /> );

		expect( screen.getByTestId( 'blackbox-challenge' ) ).toBeVisible();
		expect(
			screen.queryByRole( 'button', { name: 'Use your password instead' } )
		).not.toBeInTheDocument();
	} );

	test( 'keeps the same challenge mounted when switching to the password', async () => {
		const { rerender } = render( <SocialLinkConfirm { ...getProps() } /> );
		const challenge = screen.getByTestId( 'blackbox-challenge' );

		rerender( <SocialLinkConfirm { ...getProps( { canUsePassword: true } ) } /> );
		await userEvent.click( screen.getByRole( 'button', { name: 'Use your password instead' } ) );

		expect( screen.getByLabelText( 'Password' ) ).toBeVisible();
		expect( screen.getByTestId( 'blackbox-challenge' ) ).toBe( challenge );
	} );
} );
