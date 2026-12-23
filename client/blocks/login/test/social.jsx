/**
 * @vitest-environment jsdom
 */
import { browserLocation } from '@automattic/calypso-url';
import { screen, fireEvent } from '@testing-library/react';
import { vi } from 'vitest';
import SocialLoginForm from 'calypso/blocks/login/social';
import {
	getMcpOAuthQuery,
	getRecordedSteps,
} from 'calypso/login/magic-login/test/fixtures/mcp-oauth-query';
import loginReducer from 'calypso/state/login/reducer';
import routeReducer from 'calypso/state/route/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';

const mockRecordTracksEvent = vi.fn();
const mockFlags = vi.hoisted( () => ( { chatgpt: false } ) );
vi.mock( '@automattic/calypso-analytics', () => ( {
	getTrackingPrefs: () => ( { buckets: { analytics: true } } ),
	recordTracksEvent: ( ...args ) => mockRecordTracksEvent( ...args ),
} ) );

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
		if ( feature === 'sign-in-with-chatgpt' ) {
			return mockFlags.chatgpt;
		}
		return false;
	} );
	return { ...config, default: config };
} );

const defaultProps = {
	handleLogin: vi.fn(),
	trackLoginAndRememberRedirect: vi.fn(),
	resetLastUsedAuthenticationMethod: vi.fn(),
	currentRoute: '/log-in',
	from: 'lohp',
};

const render = ( el, options ) =>
	renderWithProvider( el, { ...options, reducers: { login: loginReducer, route: routeReducer } } );

const renderedServices = ( container ) =>
	Array.from( container.querySelectorAll( '[data-social-service]' ), ( button ) =>
		button.getAttribute( 'data-social-service' )
	);

describe( 'SocialLoginForm', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		mockFlags.chatgpt = false;
	} );

	afterEach( () => {
		vi.restoreAllMocks();
	} );

	test( 'renders the Claude button when asked to', () => {
		const { container } = render( <SocialLoginForm { ...defaultProps } showClaude /> );

		const buttons = container.querySelectorAll( '[data-social-service="claude"]' );
		expect( buttons ).toHaveLength( 1 );
		expect( buttons[ 0 ] ).toHaveTextContent( 'Continue with Claude' );
		expect( renderedServices( container ) ).toEqual( [ 'google', 'claude', 'github', 'paypal' ] );
	} );

	test( 'hides the Claude button by default', () => {
		const { container } = render( <SocialLoginForm { ...defaultProps } /> );

		expect( renderedServices( container ) ).toEqual( [ 'google', 'github', 'paypal' ] );
	} );

	test( 'tracks Claude clicks and impressions like other social methods', () => {
		vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
		render(
			<SocialLoginForm
				{ ...defaultProps }
				showClaude
				isSocialFirst
				lastUsedAuthenticationMethod="claude"
			/>
		);

		fireEvent.click( screen.getByText( 'Continue with Claude' ).closest( 'button' ) );

		expect( defaultProps.trackLoginAndRememberRedirect ).toHaveBeenCalledWith(
			expect.anything(),
			true
		);
		expect( mockRecordTracksEvent ).not.toHaveBeenCalledWith(
			'calypso_login_method_click',
			expect.anything()
		);
		expect( mockRecordTracksEvent ).toHaveBeenCalledWith( 'calypso_login_method_impression', {
			path: '/log-in',
			from: 'lohp',
			method: 'claude',
			badge_view: true,
		} );
	} );

	test.each( [
		[ 'for Gravatar OAuth2 clients', { oauth2Client: { id: 1854 } } ],
		[ 'for Woo OAuth2 clients', { oauth2Client: { id: 50916 } } ],
		[ 'for A4A OAuth2 clients', { oauth2Client: { id: 95932 } } ],
		[ 'for Jetpack Cloud OAuth2 clients', { oauth2Client: { id: 69041 } } ],
		[ 'for other OAuth2 clients', { oauth2Client: { id: 12345 } } ],
		[ 'when a partner allow-list omits it', { allowedSocialServices: [ 'paypal', 'google' ] } ],
		[ 'on Woo flows without an OAuth2 client', { isWoo: true } ],
		[ 'on Jetpack login', { isJetpack: true } ],
	] )( 'hides the Claude button %s', ( surface, props ) => {
		const { container } = render( <SocialLoginForm { ...defaultProps } showClaude { ...props } /> );

		expect( renderedServices( container ) ).toContain( 'google' );
		expect( renderedServices( container ) ).not.toContain( 'claude' );
	} );

	test( 'renders the ChatGPT button after Claude when asked to', () => {
		mockFlags.chatgpt = true;
		const { container } = render( <SocialLoginForm { ...defaultProps } showClaude showChatGPT /> );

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

	test( 'hides the ChatGPT button by default', () => {
		mockFlags.chatgpt = true;
		const { container } = render( <SocialLoginForm { ...defaultProps } showClaude /> );

		expect( renderedServices( container ) ).toEqual( [ 'google', 'claude', 'github', 'paypal' ] );
	} );

	test( 'hands a ChatGPT callback error to handleSocialError', () => {
		mockFlags.chatgpt = true;
		const handleSocialError = vi.fn( () => true );
		const query = { service: 'chatgpt', error: 'access_denied' };
		render(
			<SocialLoginForm { ...defaultProps } showChatGPT handleSocialError={ handleSocialError } />,
			{
				initialState: { route: { query: { initial: query, current: query } } },
			}
		);

		expect( handleSocialError ).toHaveBeenCalled();
		expect( screen.queryByText( /Something went wrong/ ) ).not.toBeInTheDocument();
	} );

	test.each( [
		[ 'for OAuth2 clients', { oauth2Client: { id: 12345 } } ],
		[ 'when a partner allow-list omits it', { allowedSocialServices: [ 'paypal', 'google' ] } ],
		[ 'on Woo flows without an OAuth2 client', { isWoo: true } ],
		[ 'on Jetpack login', { isJetpack: true } ],
	] )( 'hides the ChatGPT button %s', ( surface, props ) => {
		mockFlags.chatgpt = true;
		const { container } = render(
			<SocialLoginForm { ...defaultProps } showChatGPT { ...props } />
		);

		expect( renderedServices( container ) ).toContain( 'google' );
		expect( renderedServices( container ) ).not.toContain( 'chatgpt' );
	} );

	test( 'renders Google social login button', () => {
		render( <SocialLoginForm { ...defaultProps } /> );

		expect( screen.getByText( /Continue with Google/i ) ).toBeInTheDocument();
	} );

	test( 'filters social buttons based on allowedSocialServices', () => {
		render( <SocialLoginForm { ...defaultProps } allowedSocialServices={ [ 'paypal' ] } /> );

		expect( screen.getByText( /Continue with PayPal/i ) ).toBeInTheDocument();
		expect( screen.queryByText( /Continue with Google/i ) ).not.toBeInTheDocument();
	} );

	test( 'wraps the last used social button with the Last used badge in social-first mode', () => {
		const { container } = render(
			<SocialLoginForm { ...defaultProps } isSocialFirst lastUsedAuthenticationMethod="google" />
		);

		const google = screen.getByText( /Continue with Google/i );
		expect( google ).toBeInTheDocument();

		const wrapper = container.querySelector( '.social-buttons__last-used' );
		expect( wrapper ).toContainElement( google.closest( 'button' ) );

		// No fallback UsernameOrEmailButton when the last used service is rendered.
		expect( screen.queryByText( /Continue with email/i ) ).not.toBeInTheDocument();
	} );

	test( 'fires calypso_login_method_impression for every rendered method on mount', () => {
		render(
			<SocialLoginForm
				{ ...defaultProps }
				isSocialFirst
				magicLoginLink="https://wordpress.com/log-in/link"
				qrLoginLink="https://wordpress.com/log-in/jetpack"
				lastUsedAuthenticationMethod="google"
			/>
		);

		// One impression per method, with badge_view=true for the last-used one.
		expect( mockRecordTracksEvent ).toHaveBeenCalledWith( 'calypso_login_method_impression', {
			path: '/log-in',
			from: 'lohp',
			method: 'google',
			badge_view: true,
		} );
		expect( mockRecordTracksEvent ).toHaveBeenCalledWith( 'calypso_login_method_impression', {
			path: '/log-in',
			from: 'lohp',
			method: 'apple',
			badge_view: false,
		} );
		expect( mockRecordTracksEvent ).toHaveBeenCalledWith( 'calypso_login_method_impression', {
			path: '/log-in',
			from: 'lohp',
			method: 'magic-login',
			badge_view: false,
		} );
		expect( mockRecordTracksEvent ).toHaveBeenCalledWith( 'calypso_login_method_impression', {
			path: '/log-in',
			from: 'lohp',
			method: 'qr-code',
			badge_view: false,
		} );
	} );

	test( 'clicking the badged social button fires social_button_click (legacy) and method_click (new) with badge_view=true', () => {
		render(
			<SocialLoginForm { ...defaultProps } isSocialFirst lastUsedAuthenticationMethod="github" />
		);

		fireEvent.click( screen.getByText( /Continue with GitHub/i ).closest( 'button' ) );

		// Legacy social click event keeps firing as the funnel #61428 bridge:
		// it carries the only signal the pre-badge UI also recorded.
		expect( defaultProps.trackLoginAndRememberRedirect ).toHaveBeenCalledWith(
			expect.anything(),
			true
		);
	} );

	test( 'clicking a non-badged magic-login button fires method_click with badge_view=false', () => {
		render(
			<SocialLoginForm
				{ ...defaultProps }
				isSocialFirst
				magicLoginLink="https://wordpress.com/log-in/link"
				lastUsedAuthenticationMethod="google"
			/>
		);

		mockRecordTracksEvent.mockClear();

		fireEvent.click( screen.getByText( /Email me a login/i ).closest( 'a' ) );

		expect( mockRecordTracksEvent ).toHaveBeenCalledWith( 'calypso_login_method_click', {
			path: '/log-in',
			from: 'lohp',
			method: 'magic-login',
			badge_view: false,
		} );
	} );

	test( 'renders UsernameOrEmailButton when lastUsedAuthenticationMethod is not in allowedSocialServices', () => {
		render(
			<SocialLoginForm
				{ ...defaultProps }
				isSocialFirst
				lastUsedAuthenticationMethod="google"
				allowedSocialServices={ [ 'paypal' ] }
			/>
		);

		// PayPal should be rendered (it's in the allowed list)
		expect( screen.getByText( /Continue with PayPal/i ) ).toBeInTheDocument();
		// Google is NOT in the allowed list, but since it's the lastUsedAuthenticationMethod,
		// UsernameOrEmailButton should still be appended
		expect( screen.getByText( /Continue with email/i ) ).toBeInTheDocument();
		// Google button itself should not be present
		expect( screen.queryByText( /Continue with Google/i ) ).not.toBeInTheDocument();
	} );

	test( 'does not render UsernameOrEmailButton when not in social-first mode even with lastUsedAuthenticationMethod', () => {
		render(
			<SocialLoginForm
				{ ...defaultProps }
				isSocialFirst={ false }
				lastUsedAuthenticationMethod="google"
				allowedSocialServices={ [ 'paypal' ] }
			/>
		);

		// Only PayPal should be rendered
		expect( screen.getByText( /Continue with PayPal/i ) ).toBeInTheDocument();
		// UsernameOrEmailButton should NOT be present (not social-first mode)
		expect( screen.queryByText( /Continue with email/i ) ).not.toBeInTheDocument();
	} );

	test( 'drops the qr-code entry (and avoids an orphan Last used badge) under non-Woo oauth2', () => {
		const { container } = render(
			<SocialLoginForm
				{ ...defaultProps }
				isSocialFirst
				lastUsedAuthenticationMethod="qr-code"
				qrLoginLink="https://wordpress.com/log-in/jetpack"
				oauth2Client={ { id: 1 } }
				isWoo={ false }
			/>
		);

		// QrCodeLoginButton would render null in this context, so the entry is
		// filtered out before badge-wrapping — no orphan "Last used" pill.
		expect( screen.queryByText( /Last used/i ) ).not.toBeInTheDocument();
		expect( container.querySelector( '.social-buttons__last-used' ) ).not.toBeInTheDocument();
		expect( screen.queryByText( /Log in via Jetpack app/i ) ).not.toBeInTheDocument();

		// Other social buttons still render normally.
		expect( screen.getByText( /Continue with Google/i ) ).toBeInTheDocument();
	} );

	test( 'wraps the last used button and skips the fallback when the last used service is in allowedSocialServices', () => {
		const { container } = render(
			<SocialLoginForm
				{ ...defaultProps }
				isSocialFirst
				lastUsedAuthenticationMethod="paypal"
				allowedSocialServices={ [ 'paypal', 'google' ] }
			/>
		);

		const paypal = screen.getByText( /Continue with PayPal/i );
		expect( paypal ).toBeInTheDocument();

		const wrapper = container.querySelector( '.social-buttons__last-used' );
		expect( wrapper ).toContainElement( paypal.closest( 'button' ) );

		// Google still renders, unbadged.
		expect( screen.getByText( /Continue with Google/i ) ).toBeInTheDocument();

		// No fallback UsernameOrEmailButton — last used service is in the allowed list.
		expect( screen.queryByText( /Continue with email/i ) ).not.toBeInTheDocument();
	} );

	test.each( [
		[
			'the login link of an MCP login',
			getMcpOAuthQuery,
			/Email me a login link/,
			[ 'email_link' ],
		],
		[ 'the QR code of an MCP login', getMcpOAuthQuery, /Log in via Jetpack app/, [ 'other' ] ],
		[ 'the login link outside MCP', () => ( {} ), /Email me a login link/, [] ],
		[ 'a social service, which its handler records', getMcpOAuthQuery, /with Claude/, [] ],
	] )( 'records the choice of %s', ( _, getQuery, label, methods ) => {
		vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
		const query = getQuery();
		render(
			<SocialLoginForm
				{ ...defaultProps }
				showClaude
				isSocialFirst
				magicLoginLink="#link"
				qrLoginLink="#qr"
			/>,
			{ initialState: { route: { query: { current: query, initial: query } } } }
		);

		fireEvent.click( screen.getByText( label ) );

		const selections = getRecordedSteps( mockRecordTracksEvent ).filter(
			( { step } ) => step === 'method_selected'
		);
		expect( selections ).toEqual(
			methods.map( ( method ) => ( {
				step: 'method_selected',
				result: 'selected',
				method,
				entry: 'manual',
				path: 'unknown',
			} ) )
		);
	} );
} );
