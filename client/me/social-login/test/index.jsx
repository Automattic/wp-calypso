/**
 * @vitest-environment jsdom
 */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import SocialLogin from 'calypso/me/social-login';
import loginReducer from 'calypso/state/login/reducer';
import routeReducer from 'calypso/state/route/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';

const flags = vi.hoisted( () => new Set() );

vi.mock( '@automattic/calypso-config', async ( importOriginal ) => {
	const actual = await importOriginal();
	const isEnabled = ( flag ) => flags.has( flag );
	const config = Object.assign( ( key ) => actual.default( key ), actual.default, { isEnabled } );
	return { ...actual, default: config, isEnabled };
} );
vi.mock( '@automattic/load-script', () => ( {
	loadScript: vi.fn( () => new Promise( () => {} ) ),
} ) );
vi.mock( 'calypso/components/data/document-head', () => ( { default: () => null } ) );
vi.mock( 'calypso/me/reauth-required', () => ( { default: () => null } ) );
vi.mock( 'calypso/lib/two-step-authorization', () => ( { default: {} } ) );
vi.mock( 'calypso/lib/analytics/page-view-tracker', () => ( { default: () => null } ) );
vi.mock( 'calypso/state/current-user/actions', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	fetchCurrentUser: () => ( { type: 'TEST_FETCH_CURRENT_USER' } ),
} ) );

function renderPage( { connections = [], query = {} } = {} ) {
	return renderWithProvider( <SocialLogin path="/me/security/social-login" />, {
		initialState: {
			currentUser: { id: 1, user: { ID: 1, social_login_connections: connections } },
			route: { query: { initial: query, current: query } },
		},
		reducers: { login: loginReducer, route: routeReducer },
	} );
}

const claudeQuery = { signin_claude: '1' };

const settle = () => new Promise( ( resolve ) => setTimeout( resolve, 50 ) );

// The stylesheet capitalizes the Google and Apple labels.
const rowLabels = () =>
	screen.getAllByRole( 'heading', { level: 3 } ).map( ( heading ) => heading.textContent );

const getRow = ( label ) =>
	within( screen.getByRole( 'heading', { level: 3, name: label } ).closest( '.card' ) );

describe( 'SocialLogin', () => {
	beforeEach( () => {
		flags.clear();
		flags.add( 'sign-in-with-apple' ).add( 'sign-in-with-paypal' );
	} );

	test( 'hides the Claude row when the URL does not ask for it', () => {
		flags.add( 'sign-in-with-claude' );

		renderPage();

		expect( rowLabels() ).toEqual( [ 'google', 'apple', 'GitHub', 'PayPal' ] );
	} );

	test( 'shows a Claude row when the URL asks for it', () => {
		flags.add( 'sign-in-with-claude' );

		renderPage( { query: claudeQuery } );

		expect( rowLabels() ).toEqual( [ 'google', 'apple', 'Claude', 'GitHub', 'PayPal' ] );
		expect( getRow( 'Claude' ).getByRole( 'button', { name: 'Connect' } ) ).toBeVisible();
	} );

	test( 'hides the Claude row when sign-in-with-claude is off', async () => {
		let exchanges = 0;
		nock( 'https://wordpress.com' )
			.post( '/wp-login.php' )
			.query( true )
			.reply( 200, () => {
				exchanges++;
				return { success: true, data: { access_token: 'GRANT', wpcom_user_id: null } };
			} );

		renderPage( { query: { service: 'claude', code: 'HC', state: 'SS' } } );

		expect( rowLabels() ).toEqual( [ 'google', 'apple', 'GitHub', 'PayPal' ] );
		await settle();
		expect( exchanges ).toBe( 0 );
	} );

	test( 'links to the Connect to Claude page only while Claude is connected', () => {
		flags.add( 'sign-in-with-claude' );
		const name = 'Use Claude with your WordPress.com sites';

		const { unmount } = renderPage( {
			query: claudeQuery,
			connections: [
				{ service: 'claude', service_user_email: 'a@example.com' },
				{ service: 'google', service_user_email: 'a@example.com' },
			],
		} );

		const link = getRow( 'Claude' ).getByRole( 'link', { name } );
		expect( link ).toHaveAttribute( 'href', '/me/connect-claude' );
		expect( link ).toHaveAttribute( 'target', '_blank' );
		expect( link ).toHaveAttribute( 'rel', expect.stringContaining( 'noopener' ) );
		expect( screen.getAllByRole( 'link', { name } ) ).toHaveLength( 1 );
		unmount();

		renderPage( { query: claudeQuery } );

		expect( getRow( 'Claude' ).getByRole( 'button', { name: 'Connect' } ) ).toBeVisible();
		expect( screen.queryByRole( 'link', { name } ) ).not.toBeInTheDocument();
	} );

	test( 'disconnects Claude with service claude', async () => {
		flags.add( 'sign-in-with-claude' );
		const bodies = [];
		nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/me/social-login/disconnect' )
			.query( true )
			.times( 2 )
			.reply( 200, async ( request ) => {
				bodies.push( await request.json() );
				return { success: true };
			} );
		renderPage( {
			query: claudeQuery,
			connections: [ { service: 'claude', service_user_email: 'a@example.com' } ],
		} );

		expect( getRow( 'Claude' ).getByText( /a@example\.com/ ) ).toBeVisible();
		await userEvent.click( getRow( 'Claude' ).getByRole( 'button', { name: 'Disconnect' } ) );

		await waitFor( () => expect( bodies ).toHaveLength( 1 ) );
		await settle();
		expect( bodies ).toEqual( [ expect.objectContaining( { service: 'claude' } ) ] );
	} );
} );
