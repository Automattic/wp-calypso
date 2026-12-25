/**
 * @vitest-environment jsdom
 */
import config from '@automattic/calypso-config';
import page from '@automattic/calypso-router';
import { browserLocation } from '@automattic/calypso-url';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18n-calypso';
import { applyMiddleware, createStore } from 'redux';
import { thunk } from 'redux-thunk';
import { vi } from 'vitest';
import {
	PENDING_SOCIAL_LINK_KEY,
	setUpPendingSocialLink,
} from 'calypso/blocks/login/utils/pending-social-link';
import {
	getChatGPTConnectorRedirect,
	saveChatGPTConnectorRedirect,
} from 'calypso/login/chatgpt-connector/storage';
import WPLogin from 'calypso/login/wp-login';
import { LOGIN_AUTH_ACCOUNT_TYPE_REQUEST_SUCCESS } from 'calypso/state/action-types';
import { receiveLocaleSuggestions } from 'calypso/state/i18n/locale-suggestions/actions';
import i18nReducer from 'calypso/state/i18n/reducer';
import loginReducer from 'calypso/state/login/reducer';
import noticesReducer from 'calypso/state/notices/reducer';
import oauth2ClientsReducer from 'calypso/state/oauth2-clients/reducer';
import initialReducer from 'calypso/state/reducer';
import { setRoute } from 'calypso/state/route/actions';
import routeReducer from 'calypso/state/route/reducer';
import uiReducer from 'calypso/state/ui/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';

const mockWpcomPost = vi.hoisted( () => vi.fn() );

vi.mock( '@automattic/calypso-config', async ( importOriginal ) => {
	const actual = await importOriginal();
	const isEnabled = ( flag ) =>
		[ 'sign-in-with-chatgpt', 'sign-in-with-claude', 'ciab/custom-branding' ].includes( flag ) ||
		actual.isEnabled( flag );
	const mocked = Object.assign( ( key ) => actual.default( key ), actual.default, { isEnabled } );
	return { ...actual, default: mocked, isEnabled };
} );
vi.mock( '@automattic/calypso-router', () => ( { default: vi.fn() } ) );
vi.mock( 'calypso/blocks/login/utils/get-blackbox-session-id', () => ( {
	getBlackboxSessionId: vi.fn().mockResolvedValue( undefined ),
} ) );
vi.mock( 'calypso/blocks/login/blackbox-challenge' );
vi.mock( 'calypso/components/async-load', () => ( { default: () => null } ) );
vi.mock( 'calypso/components/data/document-head', () => ( { default: () => null } ) );
vi.mock( 'calypso/lib/wp', () => ( {
	default: { req: { post: ( ...args ) => mockWpcomPost( ...args ) } },
} ) );

const CALLBACK = '/log-in/chatgpt/callback';
const REFERENCE = 'q'.repeat( 43 );
const AUTHORIZE =
	'https://public-api.wordpress.com/oauth2-1/authorize/?client_id=99&redirect_uri=https%3A%2F%2Fchatgpt.com%2Fcallback&response_type=code&state=a%2Bb&from-calypso=1';
const RESUME = 'https://public-api.wordpress.com/oauth2-1/authorize/?chatgpt_resume=' + REFERENCE;

const okResponse = ( data ) => ( { ok: true, json: async () => ( { success: true, data } ) } );
const errorResponse = ( code ) => ( {
	ok: false,
	status: 400,
	text: async () =>
		JSON.stringify( {
			success: false,
			data: { email: 'person@example.test', errors: [ { code, message: 'fixture' } ] },
		} ),
} );

describe( 'Login page on return from ChatGPT', () => {
	const originalFetch = window.fetch;
	const originalScrollTo = window.scrollTo;
	let codeCount = 0;
	let answers;
	let assign;
	let replace;
	let reload;

	beforeAll( () => {
		config.disable( 'blackbox' );
	} );

	beforeEach( () => {
		answers = {};
		window.scrollTo = vi.fn();
		// The exchange and the social login stay pending until the test answers them.
		window.fetch = vi.fn( ( url ) => {
			const action = new URL( url ).searchParams.get( 'action' );
			if ( [ 'exchange-social-auth-code', 'social-login-endpoint' ].includes( action ) ) {
				return new Promise( ( resolve ) => ( answers[ action ] = resolve ) );
			}
			return Promise.resolve( okResponse( { type: 'regular' } ) );
		} );
		vi.spyOn( window.history, 'replaceState' ).mockImplementation( () => {} );
		assign = vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
		replace = vi.spyOn( browserLocation, 'replace' ).mockImplementation( () => {} );
		reload = vi.spyOn( browserLocation, 'reload' ).mockImplementation( () => {} );
	} );

	afterEach( () => {
		window.fetch = originalFetch;
		window.scrollTo = originalScrollTo;
		window.sessionStorage.clear();
		mockWpcomPost.mockReset();
		page.mockReset();
		vi.restoreAllMocks();
		jsdom.reconfigure( { url: 'https://example.com/' } );
	} );

	function renderPage( initialPath, query, initialProps ) {
		const initialUrl = `${ initialPath }?${ new URLSearchParams( query ) }`;
		jsdom.reconfigure( { url: `https://wordpress.com${ initialUrl }` } );

		const store = createStore(
			initialReducer
				.addReducer( [ 'i18n' ], i18nReducer )
				.addReducer( [ 'login' ], loginReducer )
				.addReducer( [ 'oauth2Clients' ], oauth2ClientsReducer )
				.addReducer( [ 'route' ], routeReducer )
				.addReducer( [ 'notices' ], noticesReducer )
				.addReducer( [ 'ui' ], uiReducer ),
			{},
			applyMiddleware( thunk )
		);
		store.dispatch( setRoute( initialPath, query ) );
		store.dispatch(
			receiveLocaleSuggestions( [
				{ locale: 'es', name: 'Español', availability_text: 'También disponible en' },
			] )
		);
		setUpPendingSocialLink( store, initialPath );

		const getPage = ( props ) => (
			<WPLogin isJetpack={ false } locale="en" path={ initialUrl } { ...props } />
		);
		const { rerender, unmount } = renderWithProvider( getPage( initialProps ), { store } );

		// What the router does: the route changes in the store, then the same page gets new props.
		const navigate = ( path, routeQuery, props ) =>
			act( () => {
				store.dispatch( setRoute( path, routeQuery ) );
				rerender( getPage( { path, ...props } ) );
			} );

		return { store, navigate, unmount };
	}

	function renderReturn( { isConnector = true, query } = {} ) {
		if ( isConnector ) {
			saveChatGPTConnectorRedirect( { resume: REFERENCE, redirectTo: RESUME } );
		}
		// A ChatGPT code is exchanged once per page load, so each test needs its own.
		const callbackQuery = {
			service: 'chatgpt',
			...( query ?? { code: `code-${ ++codeCount }`, state: 'signed' } ),
		};
		return renderPage( CALLBACK, callbackQuery, { socialService: 'chatgpt' } );
	}

	const answer = ( action, response ) => act( async () => answers[ action ]( response ) );
	const answerExchange = ( response = okResponse( { access_token: 'GRANT' } ) ) =>
		answer( 'exchange-social-auth-code', response );
	const answerLogin = ( response ) => answer( 'social-login-endpoint', response );
	const requestsTo = ( action ) =>
		window.fetch.mock.calls.filter( ( [ url ] ) => url.includes( `action=${ action }` ) );
	const restoreFromBackForwardCache = () =>
		act( () => {
			window.dispatchEvent( new PageTransitionEvent( 'pageshow', { persisted: true } ) );
		} );

	// By its label, because an error notice is a status too.
	const querySpinner = () => screen.queryByText( 'Loading…' );
	const queryLanguages = () => screen.queryByRole( 'link', { name: 'Español' } );

	function expectOnlySpinner() {
		expect( querySpinner() ).toBeVisible();
		expect( queryLanguages() ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'heading' ) ).not.toBeInTheDocument();
		expect( screen.queryByText( /By continuing with any of the options/ ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'link', { name: 'Create an account' } ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'button' ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'textbox' ) ).not.toBeInTheDocument();
	}

	function expectNoSpinner() {
		expect( querySpinner() ).not.toBeInTheDocument();
		expect( queryLanguages() ).toBeVisible();
	}

	function expectLoginForm() {
		expectNoSpinner();
		expect( screen.getByRole( 'heading', { name: 'Log in to WordPress.com' } ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Continue with ChatGPT' } ) ).toBeEnabled();
		expect( screen.getByLabelText( /email address or username/i ) ).toBeVisible();
	}

	test( 'shows only a spinner until a linked account leaves for the Allow screen', async () => {
		const { store, navigate } = renderReturn();
		expectOnlySpinner();

		await answerExchange();
		expectOnlySpinner();

		await answerLogin( okResponse( { redirect_to: RESUME } ) );
		await waitFor( () => expect( assign ).toHaveBeenCalledWith( RESUME ) );

		// The connector request is spent by now, and the browser is still on this page.
		expect( getChatGPTConnectorRedirect() ).toBeNull();
		navigate( CALLBACK, store.getState().route.query.current, { socialService: 'chatgpt' } );
		expectOnlySpinner();
		expect( requestsTo( 'exchange-social-auth-code' ) ).toHaveLength( 1 );
		expect( requestsTo( 'social-login-endpoint' ) ).toHaveLength( 1 );
	} );

	test( 'shows only a spinner after a click on the login page, then goes to its exact destination', async () => {
		const loginPage = renderPage( '/log-in', { redirect_to: AUTHORIZE } );
		expectLoginForm();

		await userEvent.click( screen.getByRole( 'button', { name: 'Continue with ChatGPT' } ) );

		const start = new URL( assign.mock.calls[ 0 ][ 0 ] );
		expect( start.pathname ).toBe( '/wpcom/v2/social-oidc/chatgpt/app-authorize' );
		expect( start.searchParams.has( 'chatgpt_resume' ) ).toBe( false );
		expect( window.sessionStorage.getItem( 'login_redirect_to' ) ).toBe( AUTHORIZE );
		expect( window.sessionStorage.getItem( 'chatgpt_connector_redirect_to' ) ).toBeNull();
		loginPage.unmount();
		assign.mockClear();

		renderReturn( { isConnector: false } );
		expectOnlySpinner();

		await answerExchange();
		expectOnlySpinner();
		const [ , { body } ] = requestsTo( 'social-login-endpoint' )[ 0 ];
		expect( new URLSearchParams( body ).get( 'redirect_to' ) ).toBe( AUTHORIZE );

		await answerLogin( okResponse( { redirect_to: AUTHORIZE } ) );
		await waitFor( () => expect( assign.mock.calls ).toEqual( [ [ AUTHORIZE ] ] ) );
		expectOnlySpinner();
		expect( requestsTo( 'exchange-social-auth-code' ) ).toHaveLength( 1 );
		expect( requestsTo( 'social-login-endpoint' ) ).toHaveLength( 1 );
	} );

	describe( 'without a connector request', () => {
		const queryNotices = ( store ) =>
			Object.values( store.getState().notices.items ).map( ( { text } ) => text );
		const NOTICE = 'Something went wrong when trying to connect with ChatGPT. Please try again.';

		async function expectRetry() {
			expectLoginForm();
			await userEvent.click( screen.getByRole( 'button', { name: 'Continue with ChatGPT' } ) );
			expect( assign ).toHaveBeenCalledTimes( 1 );
			expect( assign.mock.calls[ 0 ][ 0 ] ).toContain( '/social-oidc/chatgpt/app-authorize' );
		}

		test( 'brings the form back with a notice when the exchange fails, and keeps the destination', async () => {
			window.sessionStorage.setItem( 'login_redirect_to', AUTHORIZE );
			const { store } = renderReturn( { isConnector: false } );
			expectOnlySpinner();

			await answerExchange( errorResponse( 'invalid_auth_code' ) );

			expect( queryNotices( store ) ).toEqual( [ NOTICE ] );
			await expectRetry();
			expect( window.sessionStorage.getItem( 'login_redirect_to' ) ).toBe( AUTHORIZE );
		} );

		test( 'brings the form back with the error when the login is rejected', async () => {
			renderReturn( { isConnector: false } );
			await answerExchange();
			expectOnlySpinner();

			await answerLogin( errorResponse( 'link_conflict' ) );

			expect( screen.getByText( 'fixture' ) ).toBeVisible();
			await expectRetry();
		} );

		test.each( [
			[ 'a denial', { error: 'access_denied' } ],
			[ 'another error', { error: 'server_error' } ],
			[ 'an error that comes with a code', { error: 'server_error', code: 'unused', state: 's' } ],
			[ 'a code with no signed state', { code: 'unsigned' } ],
		] )( 'brings the form back with a notice after %s', async ( _, query ) => {
			const { store } = renderReturn( { isConnector: false, query } );

			await waitFor( expectLoginForm );
			expect( queryNotices( store ) ).toEqual( [ NOTICE ] );
			expect( window.fetch ).not.toHaveBeenCalled();
			expect( replace ).not.toHaveBeenCalled();
			await expectRetry();
		} );
	} );

	test.each( [ true, false ] )(
		'shows the form on a return with no code, such as a reload (connector: %s)',
		( isConnector ) => {
			renderReturn( { isConnector, query: {} } );

			expectLoginForm();
			expect( window.fetch ).not.toHaveBeenCalled();
		}
	);

	test( 'brings the form back when the exchange fails, and retries the same request', async () => {
		renderReturn();

		await answerExchange( errorResponse( 'invalid_auth_code' ) );

		expectLoginForm();
		expect( screen.getByRole( 'link', { name: 'Return to ChatGPT' } ) ).toBeVisible();
		// The used code must not get into a new history entry.
		expect( queryLanguages() ).toHaveAttribute( 'href', `${ CALLBACK }/es?service=chatgpt` );
		expect( requestsTo( 'exchange-social-auth-code' ) ).toHaveLength( 1 );

		await userEvent.click( screen.getByRole( 'button', { name: 'Continue with ChatGPT' } ) );
		expect( new URL( assign.mock.calls[ 0 ][ 0 ] ).searchParams.get( 'chatgpt_resume' ) ).toBe(
			REFERENCE
		);
	} );

	test.each( [ 'grant_invalid', 'link_conflict', 'some_new_error' ] )(
		'brings the form back when the login fails with %s',
		async ( code ) => {
			renderReturn();
			await answerExchange();

			await answerLogin( errorResponse( code ) );

			expectLoginForm();
			expect( requestsTo( 'exchange-social-auth-code' ) ).toHaveLength( 1 );
		}
	);

	test( 'brings the form back when the return has no signed state', async () => {
		renderReturn( { query: { code: `code-${ ++codeCount }` } } );

		await waitFor( expectLoginForm );
		expect( window.fetch ).not.toHaveBeenCalled();
	} );

	test( 'brings the form back when the request expires during the exchange', async () => {
		renderReturn();
		window.sessionStorage.clear();

		await answerExchange( errorResponse( 'invalid_auth_code' ) );

		expectLoginForm();
		expect( requestsTo( 'exchange-social-auth-code' ) ).toHaveLength( 1 );
	} );

	test( 'keeps the spinner while a cancel at ChatGPT goes back there', async () => {
		renderReturn( { query: { error: 'access_denied' } } );

		await waitFor( () => expect( replace ).toHaveBeenCalledWith( RESUME + '&decline=1' ) );
		// Translations that arrive before the browser leaves make the button report the error again.
		act( () => i18n.addTranslations( { Continue: [ 'Continue' ] } ) );
		expect( replace ).toHaveBeenCalledTimes( 1 );
		expect( window.fetch ).not.toHaveBeenCalled();
		expectOnlySpinner();
	} );

	test( 'creates an account only on Continue, and brings the form back when that fails', async () => {
		mockWpcomPost.mockRejectedValue( new Error( 'fixture' ) );
		renderReturn();
		await answerExchange();

		await answerLogin( errorResponse( 'unknown_user' ) );

		expectNoSpinner();
		expect( screen.getByRole( 'heading', { level: 1 } ) ).toHaveTextContent(
			'Create your account'
		);
		expect( screen.getByRole( 'heading', { name: /Continue to create one/ } ) ).toBeVisible();
		// One copy: the card has the terms, so the page's own must be gone.
		expect( screen.getAllByText( /By continuing with any of the options/ ) ).toHaveLength( 1 );
		expect( mockWpcomPost ).not.toHaveBeenCalled();

		await userEvent.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		await waitFor( expectLoginForm );
		expect( mockWpcomPost ).toHaveBeenCalledTimes( 1 );
		expect( requestsTo( 'exchange-social-auth-code' ) ).toHaveLength( 1 );
	} );

	async function createAccount( { switchLanguage, ...options } ) {
		const submit = vi.spyOn( HTMLFormElement.prototype, 'submit' ).mockImplementation( () => {} );
		mockWpcomPost.mockResolvedValue( { username: 'fixture', bearer_token: 'fixture' } );
		const { navigate } = renderReturn( options );
		await answerExchange();
		await answerLogin( errorResponse( 'unknown_user' ) );

		if ( switchLanguage ) {
			const { pathname, searchParams } = new URL( queryLanguages().href );
			navigate( pathname, Object.fromEntries( searchParams ), { socialService: 'chatgpt' } );
		}
		expectNoSpinner();
		expect( screen.getByRole( 'heading', { name: 'Create your account' } ) ).toBeVisible();
		expect( mockWpcomPost ).not.toHaveBeenCalled();

		await userEvent.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		await waitFor( () => expect( submit ).toHaveBeenCalledTimes( 1 ) );
		expect( mockWpcomPost ).toHaveBeenCalledTimes( 1 );
	}

	test.each( [
		[ 'a connector request', { isConnector: true }, RESUME ],
		[ 'an ordinary login', { isConnector: false }, 'https://wordpress.com/' ],
		[ 'a page whose language changed', { isConnector: true, switchLanguage: true }, RESUME ],
	] )(
		'shows only a spinner while a new account from %s logs in, and reloads when restored',
		async ( _, options, destination ) => {
			await createAccount( options );

			expect( document.querySelector( 'input[name="redirect_to"]' ) ).toHaveValue( destination );
			expectOnlySpinner();

			restoreFromBackForwardCache();
			expect( reload ).toHaveBeenCalledTimes( 1 );
		}
	);

	test( 'asks for the existing account, and brings the form back for a different one', async () => {
		const { store } = renderReturn();
		await answerExchange();

		await answerLogin( errorResponse( 'user_exists' ) );

		expect( await screen.findByRole( 'button', { name: 'Email me a code' } ) ).toBeVisible();
		expectNoSpinner();
		expect(
			screen.getByRole( 'heading', { name: 'Connect ChatGPT to your WordPress.com account' } )
		).toBeVisible();
		expect( screen.getByText( 'person@example.test' ) ).toBeVisible();

		restoreFromBackForwardCache();
		expect( reload ).not.toHaveBeenCalled();
		expect( screen.getByRole( 'button', { name: 'Email me a code' } ) ).toBeVisible();

		// The auth-options data layer isn't in the test store; answer it as the API does.
		act( () =>
			store.dispatch( { type: LOGIN_AUTH_ACCOUNT_TYPE_REQUEST_SUCCESS, data: { type: 'regular' } } )
		);
		await userEvent.click( screen.getByRole( 'button', { name: 'Use a different account' } ) );

		expectLoginForm();
		expect( requestsTo( 'exchange-social-auth-code' ) ).toHaveLength( 1 );
	} );

	test( 'keeps the screen of a link that was already under way', async () => {
		window.sessionStorage.setItem(
			PENDING_SOCIAL_LINK_KEY,
			JSON.stringify( {
				service: 'chatgpt',
				email: 'person@example.test',
				authInfo: { service: 'chatgpt', access_token: 'EARLIER' },
				savedAt: Date.now(),
			} )
		);

		renderReturn();
		await screen.findByRole( 'button', { name: 'Email me a code' } );
		restoreFromBackForwardCache();

		expect( reload ).not.toHaveBeenCalled();
		expectNoSpinner();
		expect( screen.getByRole( 'button', { name: 'Email me a code' } ) ).toBeVisible();
		expect(
			screen.getByRole( 'heading', { name: 'Connect ChatGPT to your WordPress.com account' } )
		).toBeVisible();

		// The returned code is still unused, so turning the link down starts its exchange.
		await userEvent.click( screen.getByRole( 'button', { name: 'Use a different account' } ) );
		expectOnlySpinner();
		expect( requestsTo( 'exchange-social-auth-code' ) ).toHaveLength( 1 );
	} );

	test( 'shows the form, not the spinner, when going back from the second factor', async () => {
		// The router keeps the path in the history state, and goes back to that path.
		const query = { service: 'chatgpt', code: `code-${ ++codeCount }`, state: 'signed' };
		window.history.replaceState.mockRestore();
		window.history.replaceState( { path: `${ CALLBACK }?${ new URLSearchParams( query ) }` }, '' );
		const { navigate } = renderReturn( { query } );
		await answerExchange();
		await answerLogin(
			okResponse( {
				redirect_to: RESUME,
				user_id: 42,
				two_step_supported_auth_types: [ 'authenticator' ],
				two_step_nonce_authenticator: 'fixture',
			} )
		);
		await waitFor( () => expect( page ).toHaveBeenCalledWith( '/log-in/authenticator' ) );

		navigate( '/log-in/authenticator', {}, { twoFactorAuthType: 'authenticator' } );
		expect( screen.getByRole( 'heading', { level: 1 } ) ).toBeVisible();
		expect( querySpinner() ).not.toBeInTheDocument();

		// The history entry lost its code when the button took it.
		const { searchParams } = new URL( window.history.state.path, window.location.origin );
		navigate( CALLBACK, Object.fromEntries( searchParams ), { socialService: 'chatgpt' } );
		expectLoginForm();
		expect( requestsTo( 'exchange-social-auth-code' ) ).toHaveLength( 1 );
	} );

	test( 'reloads when the back/forward cache brings the spinner back', async () => {
		renderReturn();
		await answerExchange();
		await answerLogin( okResponse( { redirect_to: RESUME } ) );
		await waitFor( () => expect( assign ).toHaveBeenCalledWith( RESUME ) );

		restoreFromBackForwardCache();

		expect( reload ).toHaveBeenCalledTimes( 1 );
	} );

	test( 'leaves a form that is already back alone when the back/forward cache restores it', async () => {
		renderReturn();
		await answerExchange( errorResponse( 'invalid_auth_code' ) );

		restoreFromBackForwardCache();

		expect( reload ).not.toHaveBeenCalled();
		expectLoginForm();
	} );

	// The partner's list of services leaves ChatGPT out, so nothing would take the spinner away.
	test( 'keeps the form up when partner branding hides the ChatGPT button', () => {
		window.sessionStorage.setItem( 'calypso.partner.partner-id', 'woo' );

		renderReturn();

		expectNoSpinner();
		expect( screen.getByRole( 'heading', { level: 1 } ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Continue with Google' } ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'Continue with ChatGPT' } ) ).toBeNull();
		expect( window.fetch ).not.toHaveBeenCalled();
	} );
} );
