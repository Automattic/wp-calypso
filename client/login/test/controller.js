/**
 * @vitest-environment jsdom
 */
import page from '@automattic/calypso-router';
import { combineReducers, createStore } from 'redux';
import { vi } from 'vitest';
import {
	storeSocialConnectHandoff,
	takeSocialConnectHandoff,
} from 'calypso/lib/login/social-connect-handoff-storage';
import loginReducer from 'calypso/state/login/reducer';
import {
	getSocialAccountIsLinking,
	getSocialAccountLinkAuthInfo,
	getSocialAccountLinkEmail,
} from 'calypso/state/login/selectors';
import { getOAuth2Client } from 'calypso/state/oauth2-clients/selectors';
import { redirectJetpack, login, desktopLoginFinalize, magicLoginUse } from '../controller';
import { storeDesktopLoginState } from '../desktop-login/state';

vi.mock( 'calypso/state/oauth2-clients/actions', async () => ( {
	...( await vi.importActual( 'calypso/state/oauth2-clients/actions' ) ),
	fetchOAuth2ClientData: vi.fn(),
} ) );

vi.mock( 'calypso/state/oauth2-clients/selectors', async () => ( {
	...( await vi.importActual( 'calypso/state/oauth2-clients/selectors' ) ),
	getOAuth2Client: vi.fn(),
} ) );

vi.mock( 'calypso/lib/oauth2-clients', async () => ( {
	...( await vi.importActual( 'calypso/lib/oauth2-clients' ) ),
	isWooOAuth2Client: vi.fn(),
} ) );

vi.mock( 'calypso/state/oauth2-clients/ui/selectors', async () => ( {
	...( await vi.importActual( 'calypso/state/oauth2-clients/ui/selectors' ) ),
	getCurrentOAuth2Client: vi.fn(),
} ) );

vi.mock( 'calypso/state/selectors/get-is-blaze-pro', () => ( {
	__esModule: true,
	default: vi.fn(),
} ) );

vi.mock( 'calypso/state/selectors/is-woo-jpc-flow', () => ( {
	__esModule: true,
	default: vi.fn(),
} ) );

vi.mock( '@automattic/calypso-router' );

describe( 'redirectJetpack', () => {
	it( 'preserves legacy migration login when its entry is a top-level query argument', () => {
		const context = {
			path: '/log-in',
			params: {},
			query: {
				from: 'wpcom-migration',
				redirect_to: '/jetpack/connect/authorize?plugins=wpcom-migration',
			},
			redirect: vi.fn(),
		};
		const next = vi.fn();
		redirectJetpack( context, next );
		expect( context.redirect ).not.toHaveBeenCalled();
		expect( next ).toHaveBeenCalled();
	} );

	it.each( [
		[ 'wpcom-migration', false ],
		[ 'wpcom-migration-plugin', false ],
		[ 'wpcom_migration', true ],
		[ 'wpcom_migration_dashboard', true ],
		[ 'jetpack-connector', true ],
	] )( 'keeps the expected login routing for from=%s', ( from, redirects ) => {
		const context = {
			path: '/log-in',
			params: {},
			query: {
				redirect_to: `/jetpack/connect/authorize?from=${ from }&plugins=wpcom-migration&redirect_after_auth=https%3A%2F%2Fexample.com%2Fwp-admin%2Fadmin.php%3Fpage%3Dwpcom-migration-status`,
			},
			redirect: vi.fn(),
		};
		const next = vi.fn();
		redirectJetpack( context, next );
		expect( context.redirect.mock.calls ).toEqual( redirects ? [ [ '/log-in/jetpack' ] ] : [] );
		expect( next ).toHaveBeenCalledTimes( redirects ? 0 : 1 );
	} );

	it( "does not append 'jetpack' to the login path and redirect if it's already present", () => {
		const context = {
			path: '/log-in/jetpack',
			params: { isJetpack: 'test string, not important' },
			query: { redirect_to: 'source=jetpack-plans' },
			redirect: ( path ) => {
				throw new Error( `Browser redirected to unexpected path '${ path }'` );
			},
		};
		const next = vi.fn();

		redirectJetpack( context, next );

		// If a redirect didn't occur, the test passes
		expect( next ).toHaveBeenCalled();
	} );
} );

describe( 'login', () => {
	let context;
	let next;
	let state;

	beforeEach( () => {
		state = {
			app: {},
		};

		context = {
			query: {},
			store: {
				getState: vi.fn().mockReturnValue( state ),
				dispatch: vi.fn(),
				subscribe: vi.fn(),
			},
			params: {
				flow: 'login',
			},
		};
		next = vi.fn();
	} );

	it( 'should replace page and return if context.hash and context.hash.client_id exist', async () => {
		context.hash = { client_id: '1234' };

		await login( context, next );

		expect( page.replace ).toHaveBeenCalled();
		expect( next ).not.toHaveBeenCalled();
	} );

	it( 'should throw an error if client_id exists but redirect_to does not', async () => {
		context.query.client_id = '1234';

		await login( context, next );

		expect( next ).toHaveBeenCalledWith( expect.objectContaining( { status: 401 } ) );
	} );

	it( 'should throw an error if client_id does not match redirectClientId', async () => {
		context.query.client_id = '1234';
		context.query.redirect_to = 'http://public-api.wordpress.com?client_id=different_client_id';

		await login( context, next );

		expect( next ).toHaveBeenCalledWith( expect.objectContaining( { status: 401 } ) );
	} );

	it( 'should get OAuth2Client if back parameter is present', async () => {
		context.query.client_id = '1234';
		context.query.redirect_to =
			'http://jetpack.com?back=https://public-api.wordpress.com?client_id=1234';
		getOAuth2Client.mockReturnValueOnce( {} );

		await login( context, next );

		expect( getOAuth2Client ).toHaveBeenCalledWith( state, '1234' );
		expect( next ).toHaveBeenCalled();
	} );

	it( 'should get OAuth2Client if client_id matches redirectClientId', async () => {
		context.query.client_id = '1234';
		context.query.redirect_to = 'http://public-api.wordpress.com?client_id=1234';
		getOAuth2Client.mockReturnValueOnce( {} );

		await login( context, next );

		expect( getOAuth2Client ).toHaveBeenCalledWith( state, '1234' );
		expect( next ).toHaveBeenCalled();
	} );
} );

describe( 'login social connect handoff', () => {
	const createLoginStore = () => createStore( combineReducers( { login: loginReducer } ) );
	const createContext = ( store, query = {} ) => ( {
		path: '/log-in',
		params: {},
		query,
		store,
	} );

	beforeEach( () => {
		window.sessionStorage.clear();
	} );

	// A link can carry any tokens, so they say nothing about which social account
	// this browser asked to connect.
	it.each( [
		[ 'google', { service: 'google', access_token: 'link-access', id_token: 'link-id' } ],
		[ 'github', { service: 'github', access_token: 'link-access', id_token: 'x' } ],
	] )( 'does not start linking a %s account the URL names', async ( service, tokens ) => {
		const store = createLoginStore();

		await login(
			createContext( store, { email_address: 'victim@example.com', ...tokens } ),
			vi.fn()
		);

		expect( getSocialAccountLinkAuthInfo( store.getState() ) ).toBeNull();
		expect( getSocialAccountIsLinking( store.getState() ) ).toBe( false );
	} );

	it( 'starts linking the account that signup stored, once', async () => {
		const authInfo = { service: 'google', access_token: 'own-access', id_token: 'own-id' };
		storeSocialConnectHandoff( { email: 'user@example.com', ...authInfo } );
		const store = createLoginStore();

		await login( createContext( store, { email_address: 'user@example.com' } ), vi.fn() );

		expect( getSocialAccountLinkAuthInfo( store.getState() ) ).toEqual( authInfo );
		expect( getSocialAccountLinkEmail( store.getState() ) ).toBe( 'user@example.com' );

		const laterStore = createLoginStore();
		await login( createContext( laterStore ), vi.fn() );

		expect( getSocialAccountIsLinking( laterStore.getState() ) ).toBe( false );
	} );

	it( 'leaves a stored handoff alone on the server', async () => {
		storeSocialConnectHandoff( { email: 'user@example.com', service: 'google', id_token: 'id' } );
		const store = createLoginStore();

		await login( { ...createContext( store ), isServerSide: true }, vi.fn() );

		expect( getSocialAccountIsLinking( store.getState() ) ).toBe( false );
		expect( takeSocialConnectHandoff() ).not.toBeNull();
	} );
} );

describe( 'desktopLoginFinalize', () => {
	const state = '0123456789abcdef0123456789abcdef';

	const finalize = ( hash ) => {
		const context = { hash };
		const next = vi.fn();
		desktopLoginFinalize( context, next );
		expect( next ).toHaveBeenCalled();
		return context.primary.props;
	};

	beforeEach( () => {
		window.electron = {};
		window.sessionStorage.clear();
	} );

	afterEach( () => {
		delete window.electron;
	} );

	it( 'passes the token on when the state matches the stored one', () => {
		storeDesktopLoginState( state );

		expect( finalize( { access_token: 'token', state } ) ).toEqual( {
			error: undefined,
			accessToken: 'token',
		} );
	} );

	it( 'accepts a stored state only once', () => {
		storeDesktopLoginState( state );
		finalize( { access_token: 'token', state } );

		expect( finalize( { access_token: 'token', state } ).accessToken ).toBeUndefined();
	} );

	it( 'passes the token on when no state is returned, for older Desktop app releases', () => {
		storeDesktopLoginState( state );

		expect( finalize( { access_token: 'token' } ) ).toEqual( {
			error: undefined,
			accessToken: 'token',
		} );
	} );

	it.each( [
		[ 'the state does not match', { access_token: 'token', state: 'other' }, state ],
		[ 'no state was stored', { access_token: 'token', state }, null ],
	] )( 'refuses the token when %s', ( _, hash, storedState ) => {
		if ( storedState ) {
			storeDesktopLoginState( storedState );
		}

		const props = finalize( hash );

		expect( props.accessToken ).toBeUndefined();
		expect( props.error ).toBeTruthy();
	} );

	it( 'refuses the token outside the Desktop app', () => {
		delete window.electron;
		storeDesktopLoginState( state );

		const props = finalize( { access_token: 'token', state } );

		expect( props.accessToken ).toBeUndefined();
		expect( props.error ).toBeTruthy();
	} );

	it( 'leaves the stored state for the browser when rendering on the server', () => {
		storeDesktopLoginState( state );
		const context = { hash: {}, isServerSide: true };
		const next = vi.fn();

		desktopLoginFinalize( context, next );

		expect( next ).toHaveBeenCalled();
		expect( context.primary ).toBeUndefined();
		expect( finalize( { access_token: 'token', state } ).accessToken ).toBe( 'token' );
	} );

	it( 'passes an error returned by the authorization on', () => {
		storeDesktopLoginState( state );

		expect( finalize( { error: 'access_denied', state } ) ).toEqual( {
			error: 'access_denied',
			accessToken: undefined,
		} );
	} );
} );

describe( 'magicLoginUse', () => {
	const use = ( state ) => {
		const context = { path: '/log-in/link/use', pathname: '/log-in/link/use', state };
		const next = vi.fn();
		magicLoginUse( context, next );
		expect( next ).toHaveBeenCalled();
		return context.primary.props;
	};

	it( 'passes the link email on, trimmed', () => {
		expect( use( { email: ' user@example.com ', token: 'token' } ).emailAddress ).toBe(
			'user@example.com'
		);
	} );

	it.each( [ [ ' ' ], [ '' ], [ undefined ] ] )(
		'passes no email on when the link email is %j',
		( email ) => {
			expect( use( { email, token: 'token' } ).emailAddress ).toBeFalsy();
		}
	);
} );
