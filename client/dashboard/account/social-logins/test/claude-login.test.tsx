/**
 * @vitest-environment jsdom
 */
import { browserLocation } from '@automattic/calypso-url';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dispatch } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import nock from 'nock';
import { vi } from 'vitest';
import Snackbars from '../../../app/snackbars';
import { render } from '../../../test-utils';
import ClaudeLogin from '../components/claude-login';
import GitHubLogin from '../components/github-login';
import PayPalLogin from '../components/paypal-login';

vi.mock( '@automattic/calypso-config', () => {
	const isEnabled = () => true;
	return { default: Object.assign( ( key: string ) => key, { isEnabled } ), isEnabled };
} );

const PAGE = '/me/security/social-logins';
const REDIRECT_URI = 'https://my.wordpress.com/me/security/social-logins';
const genericNotice = ( service: string ) =>
	`Something went wrong when trying to connect with ${ service }. Please try again.`;
const exchangeFailure = ( message?: unknown ) => ( {
	success: false,
	data: { errors: [ { code: 'invalid_auth_code', message } ] },
} );

const buttonProps = ( responseHandler = vi.fn() ) => ( {
	isConnected: false,
	isLoading: false,
	handleDisconnect: vi.fn(),
	redirectUri: REDIRECT_URI,
	responseHandler,
} );

function renderAt( query: string, ui: React.ReactElement ) {
	window.history.pushState( {}, '', PAGE + query );
	return render(
		<>
			{ ui }
			<Snackbars />
		</>
	);
}

function mockExchange( status: number, response: string | object ) {
	const bodies: string[] = [];
	nock( 'https://wordpress.com' )
		.post( '/wp-login.php' )
		.query( { action: 'exchange-social-auth-code' } )
		.reply( status, async ( request: Request ) => {
			bodies.push( await request.text() );
			return response;
		} );
	return bodies;
}

// A snackbar is a dismiss button. Its text also lands in the a11y live region.
const findSnackbarTexts = async () =>
	( await screen.findAllByRole( 'button', { name: 'Dismiss this notice' } ) ).map(
		( snackbar ) => snackbar.textContent
	);

const stubNavigation = () => vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );

describe( '<ClaudeLogin>', () => {
	beforeEach( () => {
		window.sessionStorage.clear();
		window.localStorage.clear();
	} );

	afterEach( () => {
		vi.restoreAllMocks();
		act( () => {
			dispatch( noticesStore ).removeAllNotices( 'snackbar' );
		} );
		window.history.pushState( {}, '', '/' );
	} );

	test( 'starts the Claude connect flow with the page URL as redirect_uri', async () => {
		const user = userEvent.setup();
		renderAt( '', <ClaudeLogin { ...buttonProps() } /> );
		const assign = stubNavigation();

		await user.click( screen.getByRole( 'button', { name: 'Connect' } ) );

		expect( assign ).toHaveBeenLastCalledWith(
			'https://public-api.wordpress.com/wpcom/v2/social-oidc/claude/app-authorize?redirect_uri=https%3A%2F%2Fmy.wordpress.com%2Fme%2Fsecurity%2Fsocial-logins&ux_mode=redirect'
		);
	} );

	test( 'keeps the PayPal and GitHub start URLs unchanged', async () => {
		const user = userEvent.setup();
		renderAt(
			'',
			<>
				<PayPalLogin { ...buttonProps() } />
				<GitHubLogin { ...buttonProps() } />
			</>
		);
		const assign = stubNavigation();
		const [ paypal, github ] = screen.getAllByRole( 'button', { name: 'Connect' } );

		await user.click( paypal );
		expect( assign ).toHaveBeenLastCalledWith(
			'https://public-api.wordpress.com/wpcom/v2/hosting/paypal/app-authorize?redirect_uri=https%3A%2F%2Fmy.wordpress.com%2Fme%2Fsecurity%2Fsocial-logins&ux_mode=redirect'
		);

		await user.click( github );
		expect( assign ).toHaveBeenLastCalledWith(
			'https://public-api.wordpress.com/wpcom/v2/hosting/github/app-authorize?redirect_uri=https%3A%2F%2Fmy.wordpress.com%2Fme%2Fsecurity%2Fsocial-logins&scope=read%253Auser%252Cuser%253Aemail&ux_mode=redirect'
		);
	} );

	test( 'shows the generic notice on a Claude error return', async () => {
		const exchanges = mockExchange( 200, {} );
		renderAt( '?service=claude&error=access_denied', <ClaudeLogin { ...buttonProps() } /> );

		expect( await findSnackbarTexts() ).toEqual( [ genericNotice( 'Claude' ) ] );
		expect( exchanges ).toEqual( [] );
	} );

	test( 'ignores a Claude return with no code or error', async () => {
		const exchanges = mockExchange( 200, {} );
		renderAt( '?service=claude', <ClaudeLogin { ...buttonProps() } /> );

		await new Promise( ( resolve ) => setTimeout( resolve, 50 ) );

		expect( screen.getByRole( 'button', { name: 'Connect' } ) ).toBeEnabled();
		expect( screen.queryByRole( 'button', { name: 'Dismiss this notice' } ) ).toBeNull();
		expect( exchanges ).toEqual( [] );
	} );

	test( 'shows the server message for invalid_auth_code', async () => {
		mockExchange( 400, exchangeFailure( 'SERVER-MESSAGE' ) );
		const props = buttonProps();
		renderAt( '?service=claude&code=HC&state=SS', <ClaudeLogin { ...props } /> );

		expect( await findSnackbarTexts() ).toEqual( [ 'SERVER-MESSAGE' ] );
		expect( props.responseHandler ).not.toHaveBeenCalled();
	} );

	test.each( [
		[ 'no message', exchangeFailure() ],
		[ 'a non-string message', exchangeFailure( { detail: 'SERVER-MESSAGE' } ) ],
		[ 'a non-JSON body', '<html>Bad Gateway</html>' ],
	] )(
		'shows the generic notice for an exchange error without a usable message: %s',
		async ( _case, body ) => {
			mockExchange( 400, body );
			renderAt( '?service=claude&code=HC&state=SS', <ClaudeLogin { ...buttonProps() } /> );

			expect( await findSnackbarTexts() ).toEqual( [ genericNotice( 'Claude' ) ] );
		}
	);

	test( 'keeps the generic exchange notice for GitHub', async () => {
		mockExchange( 400, exchangeFailure( 'SERVER-MESSAGE' ) );
		renderAt( '?service=github&code=HC&state=SS', <GitHubLogin { ...buttonProps() } /> );

		expect( await findSnackbarTexts() ).toEqual( [ genericNotice( 'GitHub' ) ] );
	} );

	test( 'does not leak the handoff code, state or grant', async () => {
		const user = userEvent.setup();
		const consoleSpies = ( [ 'log', 'info', 'warn', 'error', 'debug' ] as const ).map( ( method ) =>
			vi.spyOn( console, method )
		);
		mockExchange( 200, {
			success: true,
			data: { access_token: 'GRANT-MARKER', wpcom_user_id: null },
		} );
		const props = buttonProps();
		const { recordTracksEvent } = renderAt(
			'?service=claude&code=HC-MARKER&state=SS-MARKER',
			<ClaudeLogin { ...props } />
		);

		await waitFor( () =>
			expect( props.responseHandler ).toHaveBeenCalledWith( {
				access_token: 'GRANT-MARKER',
				service: 'claude',
			} )
		);
		stubNavigation();
		await waitFor( () =>
			expect( screen.getByRole( 'button', { name: 'Connect' } ) ).toBeEnabled()
		);
		await user.click( screen.getByRole( 'button', { name: 'Connect' } ) );

		expect( recordTracksEvent ).toHaveBeenCalled();
		const sinks = JSON.stringify( [
			vi.mocked( recordTracksEvent ).mock.calls,
			consoleSpies.map( ( spy ) => spy.mock.calls.map( String ) ),
			Object.entries( window.sessionStorage ),
			Object.entries( window.localStorage ),
		] );
		expect( sinks ).not.toMatch( /(HC|SS|GRANT)-MARKER/ );
	} );
} );
