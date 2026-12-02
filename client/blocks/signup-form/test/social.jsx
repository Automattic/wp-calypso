/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import { vi } from 'vitest';
import SignupForm from 'calypso/blocks/signup-form';
import SocialSignupForm from 'calypso/blocks/signup-form/social';
import loginReducer from 'calypso/state/login/reducer';
import routeReducer from 'calypso/state/route/reducer';
import uiReducer from 'calypso/state/ui/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';

const mockFlags = vi.hoisted( () => ( { claude: false } ) );

vi.mock( '@automattic/calypso-config', () => {
	const config = vi.fn( ( key ) => {
		if ( key === 'wpcom_signup_id' ) {
			return 'test-id';
		}
		if ( key === 'wpcom_signup_key' ) {
			return 'test-key';
		}
		return null;
	} );
	config.isEnabled = vi.fn( ( feature ) => {
		if ( feature === 'sign-in-with-paypal' ) {
			return true;
		}
		if ( feature === 'sign-in-with-claude' ) {
			return mockFlags.claude;
		}
		return false;
	} );
	return { ...config, default: config };
} );

const defaultProps = {
	handleResponse: vi.fn(),
	setCurrentStep: vi.fn(),
};

const render = ( el, options ) =>
	renderWithProvider( el, {
		...options,
		reducers: { login: loginReducer, route: routeReducer, ui: uiReducer },
	} );

const renderedServices = ( container ) =>
	Array.from( container.querySelectorAll( '[data-social-service]' ), ( button ) =>
		button.getAttribute( 'data-social-service' )
	);

describe( 'SocialSignupForm', () => {
	beforeEach( () => {
		mockFlags.claude = false;
	} );

	test( 'renders the Claude button when sign-in-with-claude is on', () => {
		mockFlags.claude = true;
		const { container } = render( <SocialSignupForm { ...defaultProps } /> );

		const buttons = container.querySelectorAll( '[data-social-service="claude"]' );
		expect( buttons ).toHaveLength( 1 );
		expect( buttons[ 0 ] ).toHaveTextContent( 'Continue with Claude' );
		expect( renderedServices( container ) ).toEqual( [ 'google', 'claude', 'github', 'paypal' ] );
	} );

	test( 'hides the Claude button when sign-in-with-claude is off', () => {
		const { container } = render( <SocialSignupForm { ...defaultProps } /> );

		expect( renderedServices( container ) ).toEqual( [ 'google', 'github', 'paypal' ] );
	} );

	test.each( [
		[ 'on Jetpack connect', 'jetpack-connect' ],
		[ 'on invites', 'accept-invite' ],
	] )( 'hides the Claude button %s', ( surface, section ) => {
		mockFlags.claude = true;
		const { container } = render(
			<SignupForm isSocialSignupEnabled submitForm={ vi.fn() } handleSocialResponse={ vi.fn() } />,
			{ initialState: { ui: { section: { name: section } } } }
		);

		expect( renderedServices( container ) ).toContain( 'google' );
		expect( renderedServices( container ) ).not.toContain( 'claude' );
	} );

	test( 'renders Google social signup button', () => {
		render( <SocialSignupForm { ...defaultProps } /> );

		expect( screen.getByText( /Continue with Google/i ) ).toBeInTheDocument();
	} );

	test( 'filters social buttons based on allowedSocialServices', () => {
		render( <SocialSignupForm { ...defaultProps } allowedSocialServices={ [ 'paypal' ] } /> );

		expect( screen.getByText( /Continue with PayPal/i ) ).toBeInTheDocument();
		expect( screen.queryByText( /Continue with Google/i ) ).not.toBeInTheDocument();
	} );

	test( 'shows only specified social buttons from allowedSocialServices', () => {
		render(
			<SocialSignupForm { ...defaultProps } allowedSocialServices={ [ 'paypal', 'google' ] } />
		);

		expect( screen.getByText( /Continue with PayPal/i ) ).toBeInTheDocument();
		expect( screen.getByText( /Continue with Google/i ) ).toBeInTheDocument();
	} );

	test( 'adds email button at the end when isSocialFirst and email is not in allowedSocialServices', () => {
		render(
			<SocialSignupForm
				{ ...defaultProps }
				isSocialFirst
				allowedSocialServices={ [ 'paypal', 'google' ] }
			/>
		);

		expect( screen.getByText( /Continue with PayPal/i ) ).toBeInTheDocument();
		expect( screen.getByText( /Continue with Google/i ) ).toBeInTheDocument();
		// Email button should be added at the end
		expect( screen.getByText( /Continue with email/i ) ).toBeInTheDocument();
	} );

	test( 'does not duplicate email button when email is already in allowedSocialServices', () => {
		render(
			<SocialSignupForm
				{ ...defaultProps }
				isSocialFirst
				allowedSocialServices={ [ 'paypal', 'email' ] }
			/>
		);

		const emailButtons = screen.getAllByText( /Continue with email/i );
		expect( emailButtons ).toHaveLength( 1 );
	} );

	test( 'does not show email button when not in isSocialFirst mode', () => {
		render(
			<SocialSignupForm
				{ ...defaultProps }
				isSocialFirst={ false }
				allowedSocialServices={ [ 'paypal', 'google' ] }
			/>
		);

		expect( screen.getByText( /Continue with PayPal/i ) ).toBeInTheDocument();
		expect( screen.getByText( /Continue with Google/i ) ).toBeInTheDocument();
		expect( screen.queryByText( /Continue with email/i ) ).not.toBeInTheDocument();
	} );
} );
