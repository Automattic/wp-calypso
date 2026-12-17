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

const mockFlags = vi.hoisted( () => ( { claude: false, chatgpt: false } ) );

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
		if ( feature === 'sign-in-with-chatgpt' ) {
			return mockFlags.chatgpt;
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

const renderedServices = ( container ) =>
	Array.from( container.querySelectorAll( '[data-social-service]' ), ( button ) =>
		button.getAttribute( 'data-social-service' )
	);

const userExists = { error: 'user_exists', email: 'a@example.com' };

const routeQuery = ( query ) => ( { route: { query: { current: query, initial: query } } } );
const chatGPTEntry = routeQuery( { signin_chatgpt: '1' } );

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

	test.each( [
		[ 'claude', 'redirect' ],
		[ 'claude', 'notice link' ],
		[ 'chatgpt', 'redirect' ],
		[ 'chatgpt', 'notice link' ],
	] )(
		'hands the %s grant to the login page outside the URL on the %s',
		async ( service, trigger ) => {
			const socialInfo = { service, access_token: 'GRANT', id_token: null };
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
		mockFlags.chatgpt = false;
	} );

	test( 'renders the ChatGPT button after Claude with signin_chatgpt=1', () => {
		mockFlags.claude = true;
		mockFlags.chatgpt = true;
		const { container } = render( <SocialSignupForm { ...defaultProps } />, {
			initialState: chatGPTEntry,
		} );

		const button = screen.getByRole( 'button', { name: 'Continue with ChatGPT' } );
		expect( button ).toBeVisible();
		expect( button ).toHaveAttribute( 'data-oai-siwc-button' );
		expect( renderedServices( container ) ).toEqual( [
			'google',
			'claude',
			'chatgpt',
			'github',
			'paypal',
		] );
	} );

	test( 'hides the ChatGPT button when sign-in-with-chatgpt is off', () => {
		const { container } = render( <SocialSignupForm { ...defaultProps } />, {
			initialState: chatGPTEntry,
		} );

		expect( renderedServices( container ) ).not.toContain( 'chatgpt' );
	} );

	test.each( [
		[ 'without a query', {} ],
		[ 'with signin_chatgpt=0', { signin_chatgpt: '0' } ],
		[ 'with only signin_claude=1', { signin_claude: '1' } ],
	] )( 'hides the ChatGPT button %s', ( name, query ) => {
		mockFlags.claude = true;
		mockFlags.chatgpt = true;
		const { container } = render( <SocialSignupForm { ...defaultProps } />, {
			initialState: routeQuery( query ),
		} );

		expect( renderedServices( container ) ).toEqual( [ 'google', 'claude', 'github', 'paypal' ] );
	} );

	test( 'finishes a ChatGPT signup on the return from ChatGPT without signin_chatgpt', async () => {
		mockFlags.chatgpt = true;
		vi.stubGlobal( 'fetch', async () => ( {
			ok: true,
			json: async () => ( { success: true, data: { access_token: 'GRANT' } } ),
		} ) );
		const handleResponse = vi.fn();

		render( <SocialSignupForm { ...defaultProps } handleResponse={ handleResponse } />, {
			initialState: routeQuery( { service: 'chatgpt', code: 'HC', state: 'SS' } ),
		} );

		await waitFor( () => expect( handleResponse ).toHaveBeenCalled() );
		expect( handleResponse.mock.calls[ 0 ] ).toEqual(
			expect.arrayContaining( [ 'chatgpt', 'GRANT' ] )
		);
		vi.unstubAllGlobals();
	} );

	test.each( [
		[ 'on Jetpack connect', 'jetpack-connect' ],
		[ 'on invites', 'accept-invite' ],
	] )( 'hides the ChatGPT button %s', ( surface, section ) => {
		mockFlags.chatgpt = true;
		const { container } = render(
			<SignupForm isSocialSignupEnabled submitForm={ vi.fn() } handleSocialResponse={ vi.fn() } />,
			{ initialState: { ...chatGPTEntry, ui: { section: { name: section } } } }
		);

		expect( renderedServices( container ) ).toContain( 'google' );
		expect( renderedServices( container ) ).not.toContain( 'chatgpt' );
	} );

	test( 'renders the Claude button when sign-in-with-claude is on', () => {
		mockFlags.claude = true;
		const { container } = render( <SocialSignupForm { ...defaultProps } /> );

		const buttons = container.querySelectorAll( '[data-social-service="claude"]' );
		expect( buttons ).toHaveLength( 1 );
		expect( buttons[ 0 ] ).toHaveTextContent( 'Continue with Claude' );
		expect( renderedServices( container ) ).toEqual( [ 'google', 'claude', 'github', 'paypal' ] );
	} );

	test( 'finishes a Claude signup on the return from Claude', async () => {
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
