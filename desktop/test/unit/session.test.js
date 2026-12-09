import { vi } from 'vitest';
import keychain from '../../app/lib/keychain';
import sessionManager from '../../app/lib/session';

vi.mock( '../../app/lib/keychain', () =>
	( ( m ) => ( { ...m, default: m } ) )( {
		write: vi.fn( () => Promise.resolve() ),
		clear: vi.fn(),
	} )
);
vi.mock( '../../app/lib/logger', () => ( {
	default: () => ( {
		info: vi.fn(),
		debug: vi.fn(),
		error: vi.fn(),
	} ),
} ) );

const loggedInCookie = {
	name: 'wordpress_logged_in',
	domain: '.wordpress.com',
	value: 'user%7Ctoken',
};

const apiSecCookie = { name: 'wp_api_sec', domain: '.public-api.wordpress.com', value: 'sec' };
const apiCookie = { name: 'wp_api', domain: '.public-api.wordpress.com', value: 'api' };

describe( 'SessionManager', () => {
	let onCookieChanged;
	let loggedIn;
	let loggedOut;
	let apiConnect;
	let apiDisconnect;
	let jar;
	let cookies;

	beforeEach( async () => {
		vi.clearAllMocks();
		sessionManager.removeAllListeners();

		jar = { wordpress_logged_in: loggedInCookie };
		cookies = {
			get: vi.fn( ( { name } ) => Promise.resolve( jar[ name ] ? [ jar[ name ] ] : [] ) ),
			on: vi.fn( ( event, listener ) => ( onCookieChanged = listener ) ),
		};
		await sessionManager.init( { webContents: { session: { cookies } } } );

		loggedIn = vi.fn();
		loggedOut = vi.fn();
		sessionManager.on( 'logged-in', loggedIn );
		sessionManager.on( 'logged-out', loggedOut );
		apiConnect = vi.fn();
		apiDisconnect = vi.fn();
		sessionManager.on( 'api:connect', apiConnect );
		sessionManager.on( 'api:disconnect', apiDisconnect );
		vi.clearAllMocks();
	} );

	it( 'starts logged in when the login cookie exists', () => {
		expect( sessionManager.isLoggedIn() ).toBe( true );
	} );

	it( 'ignores the removal half of a cookie overwrite', async () => {
		await onCookieChanged( {}, loggedInCookie, 'overwrite', true );

		expect( loggedOut ).not.toHaveBeenCalled();
		expect( keychain.clear ).not.toHaveBeenCalled();
		expect( sessionManager.isLoggedIn() ).toBe( true );

		await onCookieChanged( {}, { ...loggedInCookie, value: 'new' }, 'inserted', false );

		expect( loggedIn ).toHaveBeenCalledTimes( 1 );
		expect( keychain.write ).toHaveBeenCalledWith( 'wordpress_logged_in', 'new' );
	} );

	it.each( [ 'explicit', 'expired', 'expired-overwrite', 'evicted' ] )(
		"logs out when the login cookie is removed with cause '%s'",
		async ( cause ) => {
			await onCookieChanged( {}, loggedInCookie, cause, true );

			expect( loggedOut ).toHaveBeenCalledTimes( 1 );
			expect( keychain.clear ).toHaveBeenCalledTimes( 1 );
			expect( sessionManager.isLoggedIn() ).toBe( false );
			expect( apiDisconnect ).toHaveBeenCalledTimes( 1 );
		}
	);

	it( 'connects notifications once the API cookies arrive after sign-in', async () => {
		jar.wp_api = apiCookie;
		await onCookieChanged( {}, apiCookie, 'inserted', false );
		expect( apiConnect ).not.toHaveBeenCalled();

		jar.wp_api_sec = apiSecCookie;
		await onCookieChanged( {}, apiSecCookie, 'inserted', false );
		await onCookieChanged( {}, apiSecCookie, 'inserted', false );

		expect( apiConnect ).toHaveBeenCalledTimes( 1 );
		expect( keychain.write ).toHaveBeenCalledWith( 'wp_api_sec', 'sec' );
		expect( keychain.write ).toHaveBeenCalledWith( 'wp_api', 'api' );
		expect( cookies.get ).toHaveBeenCalledWith( {
			url: 'https://public-api.wordpress.com/wp-admin/rest-proxy/',
			name: 'wp_api',
		} );

		await onCookieChanged( {}, apiSecCookie, 'expired', true );
		expect( apiDisconnect ).not.toHaveBeenCalled();
	} );
} );
