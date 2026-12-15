/**
 * @vitest-environment jsdom
 */
import page from '@automattic/calypso-router';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { applyMiddleware, createStore } from 'redux';
import { thunk } from 'redux-thunk';
import { vi } from 'vitest';
import SignupForm from 'calypso/blocks/signup-form';
import SocialSignupForm from 'calypso/blocks/signup-form/social';
import { takeSocialConnectHandoff } from 'calypso/lib/login/social-connect-handoff-storage';
import loginReducer from 'calypso/state/login/reducer';
import initialReducer from 'calypso/state/reducer';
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

vi.mock( '@automattic/calypso-router', () => ( { default: vi.fn() } ) );

const defaultProps = {
	handleResponse: vi.fn(),
	setCurrentStep: vi.fn(),
};

const render = ( el, options ) =>
	renderWithProvider( el, {
		...options,
		reducers: { login: loginReducer, route: routeReducer, ui: uiReducer },
	} );

const claudeUrl = { route: { query: { current: { signin_claude: '1' }, initial: {} } } };

const renderedServices = ( container ) =>
	Array.from( container.querySelectorAll( '[data-social-service]' ), ( button ) =>
		button.getAttribute( 'data-social-service' )
	);

const userExists = { error: 'user_exists', email: 'a@example.com' };

const createTestStore = () =>
	createStore(
		initialReducer
			.addReducer( [ 'login' ], loginReducer )
			.addReducer( [ 'route' ], routeReducer )
			.addReducer( [ 'ui' ], uiReducer ),
		applyMiddleware( thunk )
	);

// The two ways to /log-in: on mount, or from the link in the "account exists" notice.
async function goToLogin( trigger, socialInfo ) {
	const viaLink = trigger === 'notice link';
	renderWithProvider(
		<SignupForm
			submitForm={ vi.fn() }
			shouldDisplayUserExistsError={ viaLink }
			step={ { ...socialInfo, status: 'invalid', errors: [ userExists ] } }
		/>,
		{ store: createTestStore() }
	);
	if ( viaLink ) {
		await userEvent.click( screen.getByRole( 'link', { name: 'Log in to connect it' } ) );
	}
	expect( page ).toHaveBeenCalledTimes( 1 );
	return vi.mocked( page ).mock.calls[ 0 ][ 0 ];
}

describe( 'signup with an existing account', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		window.sessionStorage.clear();
	} );

	test.each( [ 'redirect', 'notice link' ] )(
		'hands the Claude grant to the login page outside the URL on the %s',
		async ( trigger ) => {
			const socialInfo = { service: 'claude', access_token: 'GRANT', id_token: null };
			const url = new URL( await goToLogin( trigger, socialInfo ), 'https://wordpress.com' );

			expect( url.pathname ).toBe( '/log-in' );
			expect( url.href ).not.toContain( 'GRANT' );
			expect( takeSocialConnectHandoff() ).toEqual( { email: userExists.email, ...socialInfo } );
		}
	);
} );

describe( 'SocialSignupForm', () => {
	beforeEach( () => {
		mockFlags.claude = false;
	} );

	test( 'renders the Claude button when the URL asks for it', () => {
		mockFlags.claude = true;
		const { container } = render( <SocialSignupForm { ...defaultProps } />, {
			initialState: claudeUrl,
		} );

		const buttons = container.querySelectorAll( '[data-social-service="claude"]' );
		expect( buttons ).toHaveLength( 1 );
		expect( buttons[ 0 ] ).toHaveTextContent( 'Continue with Claude' );
		expect( renderedServices( container ) ).toEqual( [ 'google', 'claude', 'github', 'paypal' ] );
	} );

	// Catches the launch gate hiding the button that exchanges the code, which would end the signup there.
	test( 'finishes a Claude signup whose return URL has no signin_claude', async () => {
		mockFlags.claude = true;
		vi.stubGlobal( 'fetch', async () => ( {
			ok: true,
			json: async () => ( { success: true, data: { access_token: 'GRANT' } } ),
		} ) );
		const handleResponse = vi.fn();
		const query = { service: 'claude', code: 'HC', state: 'SS' };

		render( <SocialSignupForm { ...defaultProps } handleResponse={ handleResponse } />, {
			initialState: { route: { query: { current: query, initial: query } } },
		} );

		await waitFor( () => expect( handleResponse ).toHaveBeenCalled() );
		expect( handleResponse.mock.calls[ 0 ] ).toEqual(
			expect.arrayContaining( [ 'claude', 'GRANT' ] )
		);
		vi.unstubAllGlobals();
	} );

	test( 'hides the Claude button when the URL does not ask for it', () => {
		mockFlags.claude = true;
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
			{ initialState: { ...claudeUrl, ui: { section: { name: section } } } }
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
