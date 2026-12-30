import { IncomingMessage } from 'http';
import mockFs from 'mock-fs';
import { vi } from 'vitest';
import sections from 'calypso/sections';

vi.mock( 'child_process', () =>
	( ( m ) => ( { ...m, default: m } ) )( {
		execSync: vi.fn(),
	} )
);

vi.mock( '@automattic/calypso-config', () => {
	const impl = vi.fn();
	impl.isEnabled = vi.fn();
	return {
		default: impl,
		isEnabled: impl.isEnabled,
		// `buildApp()` sets the environment on the default export.
		get serverEnvId() {
			return impl.serverEnvId;
		},
	};
} );

vi.mock( 'calypso/server/sanitize', () => ( { default: vi.fn() } ) );

vi.mock( 'calypso/sections', async () => {
	// eslint-disable-next-line no-shadow
	const { default: sections } = await vi.importActual( 'calypso/sections' );
	sections
		.filter( ( section ) => section.isomorphic )
		.forEach( ( section ) => {
			section.load = vi.fn( () => ( {
				default: vi.fn(),
			} ) );
		} );
	return { default: sections };
} );

const mockSections = vi.hoisted( () => ( { disabled: [] } ) );
vi.mock( 'calypso/sections-filter', () => ( {
	default: vi.fn( ( { name } ) => ! mockSections.disabled.includes( name ) ),
} ) );

vi.mock( 'calypso/login', () => {
	const impl = vi.fn();
	impl.LOGIN_SECTION_DEFINITION = {
		name: 'login',
		paths: [ '/log-in' ],
		module: 'login',
		enableLoggedOut: true,
		isomorphic: true,
	};
	return { ...impl, default: impl };
} );

vi.mock( 'calypso/server/isomorphic-routing', () => ( {
	serverRouter: vi.fn(),
	getNormalizedPath: vi.fn(),
	getCacheKey: vi.fn(),
} ) );

vi.mock( 'calypso/server/render', () => ( {
	serverRender: vi.fn(),
	renderJsx: vi.fn(),
	attachBuildTimestamp: vi.fn(),
	attachHead: vi.fn(),
	attachI18n: vi.fn(),
	bumpStat: vi.fn(),
	customizeClientDataForRequest: vi.fn(),
} ) );

vi.mock( 'calypso/server/state-cache', () => ( { default: new Map() } ) );

vi.mock( 'calypso/server/user-bootstrap', () => ( { default: vi.fn() } ) );

vi.mock( 'calypso/state/create-store', () => ( {
	createReduxStore: vi.fn(),
} ) );

vi.mock( 'calypso/state/redux-store', () => ( {
	setStore: vi.fn(),
	registerReducer: vi.fn(),
} ) );

vi.mock( 'calypso/state/reducer', () => ( { default: vi.fn() } ) );

vi.mock( 'calypso/state/current-user/actions', () => ( {
	setCurrentUser: vi.fn(),
} ) );

vi.mock( 'calypso/lib/paths', () => ( {
	login: vi.fn(),
} ) );

vi.mock( 'calypso/server/lib/analytics', () =>
	( ( m ) => ( { ...m, default: m } ) )( {
		tracks: {
			recordEvent: vi.fn(),
		},
		logstash: {
			log: vi.fn(),
		},
	} )
);

vi.mock( 'calypso/lib/i18n-utils', () =>
	( ( m ) => ( { ...m, default: m } ) )( {
		getLanguage: vi.fn( ( lang ) => ( { langSlug: lang } ) ),
		filterLanguageRevisions: vi.fn(),
	} )
);

vi.mock( 'calypso/lib/oauth2-clients', () => ( {
	isWooOAuth2Client: vi.fn(),
	getOAuth2RedirectUri: vi.fn( () => null ),
	isMobileAppRedirectUri: vi.fn( () => false ),
} ) );

const createMockStore = () => ( {
	dispatch: vi.fn(),
	getState: vi.fn( () => ( { documentHead: { meta: [] } } ) ),
} );

/**
 * Builds an app for an specific environment.
 *
 * This test has a complex setup because the environment. Loading the environment is a side
 * effect perform when `../index.js` is imported, so it is tricky to mock. Instead of spreading
 * this logic across all tests, we have a builder pattern to load the app.
 *
 * As it resets the module registry, any mock set outside this builder won't be visible for the
 * built app. That's why we need to import mocks here and expose them via getMocks();
 * @param environment the environment
 */
const buildApp = async ( environment ) => {
	let mocks = {};
	const tearDown = [];
	let defaultUrl = '/';
	const defaultCookies = {};
	let userAgent = '';

	// We need to restore modules and filesystem so importing modules below works
	mockFs.restore();
	vi.resetModules();

	// Load the app. Importing these modules after resetting the registry gives us the instances the
	// app uses, so we can change their mock implementation later or make assertions about them.
	mocks.config = ( await import( '@automattic/calypso-config' ) ).default;
	const {
		attachBuildTimestamp,
		attachI18n,
		attachHead,
		bumpStat,
		customizeClientDataForRequest,
		renderJsx,
		serverRender,
	} = await import( 'calypso/server/render' );
	mocks = {
		...mocks,
		attachBuildTimestamp,
		attachI18n,
		attachHead,
		bumpStat,
		customizeClientDataForRequest,
		renderJsx,
		serverRender,
	};
	mocks.sanitize = ( await import( 'calypso/server/sanitize' ) ).default;
	mocks.createReduxStore = ( await import( 'calypso/state/create-store' ) ).createReduxStore;
	mocks.createReduxStore.mockImplementation( createMockStore );
	mocks.execSync = ( await import( 'child_process' ) ).execSync;
	mocks.login = ( await import( 'calypso/lib/paths' ) ).login;
	mocks.getBootstrappedUser = ( await import( 'calypso/server/user-bootstrap' ) ).default;
	mocks.setCurrentUser = ( await import( 'calypso/state/current-user/actions' ) ).setCurrentUser;
	mocks.analytics = ( await import( 'calypso/server/lib/analytics' ) ).default;

	// Set the environment. This has to be done before importing `../index.js`
	mocks.config.serverEnvId = environment;
	mocks.config.mockImplementation(
		( key ) =>
			( {
				hostname: 'valid.hostname',
				magnificent_non_en_locales: [ 'ar', 'es' ],
				port: 3000,
				env_id: environment,
				rtl: false,
				i18n_default_locale_slug: 'en',
				favicon_url: 'http://favicon.url/',
				enable_all_sections: true,
			} )[ key ]
	);

	const { default: appFactory } = await import( '../index' );
	const app = appFactory();

	return {
		withUrl( url ) {
			defaultUrl = url;
			tearDown.push( () => ( defaultUrl = '/' ) );
		},
		withAuthenticatedUser() {
			defaultCookies.wordpress_logged_in = true;
			tearDown.push( () => delete defaultCookies.wordpress_logged_in );
		},
		withAnonymousUser() {
			defaultCookies.wordpress_logged_in = false;
			tearDown.push( () => delete defaultCookies.wordpress_logged_in );
		},
		withMockFilesystem() {
			const assetsList = [
				'/calypso/evergreen/entry-main.1.min.js',
				'/calypso/evergreen/entry-main.2.min.js',
				'/calypso/evergreen/entry-main.3.min.css',
				'/calypso/evergreen/entry-main.4.min.rtl.css',
			];
			const assets = {
				manifests: [
					'/* webpack manifest for evergreen */',
					'/* webpack runtime for evergreen */',
				],
				assets: {
					'entry-main': assetsList,
					'entry-domains-landing': assetsList.map( ( asset ) =>
						asset.replace( 'entry-main', 'entry-domains-landing' )
					),
					'entry-gutenboarding': assetsList.map( ( asset ) =>
						asset.replace( 'entry-main', 'entry-gutenboarding' )
					),
					'entry-browsehappy': assetsList.map( ( asset ) =>
						asset.replace( 'entry-main', 'entry-browsehappy' )
					),
					'entry-dashboard-dotcom': assetsList.map( ( asset ) =>
						asset.replace( 'entry-main', 'entry-dashboard-dotcom' )
					),
					...Object.fromEntries(
						sections.map( ( section ) => [
							section.name,
							[
								`/calypso/evergreen/${ section.name }.js`,
								`/calypso/evergreen/${ section.name }.css`,
								`/calypso/evergreen/${ section.name }.rtl.css`,
							],
						] )
					),
				},
			};
			mockFs( {
				'./build/assets.json': JSON.stringify( assets ),
				'./public/languages/lang-revisions.json': JSON.stringify( { es: 1234 } ),
			} );
			tearDown.push( () => mockFs.restore() );
		},
		withEvergreenBrowser() {
			userAgent =
				'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/79.0.3945.130 Safari/537.36';
			tearDown.push( () => ( userAgent = '' ) );
			return this;
		},
		withNonEvergreenBrowser() {
			userAgent = 'Mozilla/5.0 (Windows NT 10.0; Trident/7.0; rv:11.0) like Gecko';
			tearDown.push( () => ( userAgent = '' ) );
			return this;
		},
		withConfigEnabled( enabledOptions ) {
			mocks.config.isEnabled.mockImplementation( ( key ) => {
				return enabledOptions[ key ];
			} );
			tearDown.push( () => mocks.config.isEnabled.mockReset() );
		},
		withMockedVariable( object, name, value ) {
			const valueExists = name in object;
			const oldValue = object[ name ];
			object[ name ] = value;
			tearDown.push( () => {
				// If there was an old value, restore it. Otherwise delete
				// the mocked value. This is required for process.env
				if ( valueExists ) {
					object[ name ] = oldValue;
				} else {
					delete object[ name ];
				}
			} );
		},
		withRenderJSX( value ) {
			mocks.renderJsx.mockImplementation( () => value );
			tearDown.push( () => mocks.renderJsx.mockReset() );
		},
		withFailedRenderJSX( error ) {
			mocks.renderJsx.mockImplementation( () => {
				throw error;
			} );
			tearDown.push( () => mocks.renderJsx.mockReset() );
		},
		withExecCommands( commands ) {
			mocks.execSync.mockImplementation( ( command ) => commands[ command ] );
			tearDown.push( () => mocks.execSync.mockReset() );
		},
		withServerRender( output ) {
			mocks.serverRender.mockImplementation( ( req, res ) => res.send( output ) );
			tearDown.push( () => mocks.serverRender.mockReset() );
		},
		withBootstrapUser( user ) {
			mocks.getBootstrappedUser.mockImplementation( () => Promise.resolve( user ) );
			tearDown.push( () => mocks.getBootstrappedUser.mockReset() );
		},
		withFailedBootstrapUser( error ) {
			mocks.getBootstrappedUser.mockImplementation( () => Promise.reject( error ) );
			tearDown.push( () => mocks.getBootstrappedUser.mockReset() );
		},
		withReduxStore( store ) {
			mocks.createReduxStore.mockImplementation( () => store );
			tearDown.push( () => mocks.createReduxStore.mockImplementation( createMockStore ) );
		},
		withSetCurrentAction( action ) {
			mocks.setCurrentUser.mockImplementation( () => action );
			tearDown.push( () => mocks.setCurrentUser.mockReset() );
		},
		run( { request = {}, response = {} } = {} ) {
			return new Promise( ( resolve ) => {
				const mockRequest = Object.assign( new IncomingMessage(), {
					body: {},
					cookies: defaultCookies,
					query: {},
					params: {},
					// Setup by parent app using 'express-useragent'
					useragent: {
						source: '',
					},
					headers: {
						'user-agent': userAgent,
					},
					url: defaultUrl,
					method: 'GET',
					get: vi.fn(),
					socket: {},
					logger: {
						error: vi.fn(),
					},
					...request,
				} );

				const mockResponse = {
					setHeader: vi.fn(),
					getHeader: vi.fn(),
					clearCookie: vi.fn(),
					send: vi.fn( () => {
						resolve( {
							request: mockRequest,
							response: mockResponse,
						} );
					} ),
					end: vi.fn( () => {
						resolve( {
							request: mockRequest,
							response: mockResponse,
						} );
					} ),
					redirect: vi.fn( () => {
						resolve( {
							request: mockRequest,
							response: mockResponse,
						} );
					} ),
					...response,
				};

				app( mockRequest, mockResponse );
			} );
		},
		getMocks() {
			return mocks;
		},
		reset() {
			tearDown.forEach( ( method ) => method() );
			tearDown.length = 0;
		},
	};
};

// The first build loads the app's modules, which can take longer than a hook's 10s timeout on a busy
// CI agent. Building one at the top level loads them outside any timeout, and the builds in the hooks
// below reuse them.
await buildApp( 'production' );

const assertDefaultContext = ( { url, entry } ) => {
	let app;

	beforeAll( async () => {
		// Building an app is expensive, so we build it once here and set its mocks before each test.
		app = await buildApp( 'production' );
	} );

	beforeEach( () => {
		app.withUrl( url );
		app.withConfigEnabled( { 'use-translation-chunks': true } );
		app.withServerRender( '' );
		app.withMockFilesystem();
		app.withEvergreenBrowser();
	} );

	afterEach( () => {
		app.reset();
	} );

	it( 'sets the commit sha using the value from COMMIT_SHA', async () => {
		app.withMockedVariable( process.env, 'COMMIT_SHA', 'abcabc' );
		const { request } = await app.run();
		expect( request.context.commitSha ).toBe( 'abcabc' );
	} );

	it( 'sets the commit sha to "(unknown)"', async () => {
		const { request } = await app.run();
		expect( request.context.commitSha ).toBe( '(unknown)' );
	} );

	it( 'sets the debug mode for the compiler', async () => {
		const { request } = await app.run();
		expect( request.context.compileDebug ).toBe( false );
	} );

	it( 'sets the user to false', async () => {
		const { request } = await app.run();
		expect( request.context.user ).toBe( false );
	} );

	it( 'sets the environment', async () => {
		const { request } = await app.run();
		expect( request.context.env ).toBe( 'production' );
	} );

	it( 'sets the sanitize method', async () => {
		const { request } = await app.run();
		expect( request.context.sanitize ).toEqual( app.getMocks().sanitize );
	} );

	it( 'sets lang to the default', async () => {
		const { request } = await app.run();
		expect( request.context.lang ).toEqual( 'en' );
	} );

	if ( entry ) {
		it( 'sets the entrypoint', async () => {
			const { request } = await app.run();
			expect( request.context.entrypoint ).toEqual( {
				js: [ `/calypso/evergreen/${ entry }.1.min.js`, `/calypso/evergreen/${ entry }.2.min.js` ],
				'css.ltr': [ `/calypso/evergreen/${ entry }.3.min.css` ],
				'css.rtl': [ `/calypso/evergreen/${ entry }.4.min.rtl.css` ],
			} );
		} );
	}

	it( 'sets the manifest', async () => {
		const { request } = await app.run();
		expect( request.context.manifests ).toEqual( [
			'/* webpack manifest for evergreen */',
			'/* webpack runtime for evergreen */',
		] );
	} );

	it( 'sets the featuresHelper when config is enabled', async () => {
		app.withConfigEnabled( { 'dev/features-helper': true } );
		const { request } = await app.run();
		expect( request.context.featuresHelper ).toEqual( true );
	} );

	it( 'sets the featuresHelper when config is disabled', async () => {
		app.withConfigEnabled( { 'dev/features-helper': false } );
		const { request } = await app.run();
		expect( request.context.featuresHelper ).toEqual( false );
	} );

	it( 'sets redux store', async () => {
		const theStore = {};
		app.withReduxStore( theStore );

		const { request } = await app.run();

		expect( request.context.store ).toEqual( theStore );
	} );

	describe( 'sets the target in production mode', () => {
		beforeEach( () => {
			app.withMockedVariable( process.env, 'NODE_ENV', 'production' );
		} );

		it( 'serves evergreen for all browsers', async () => {
			const { request } = await app.run();
			expect( request.context.target ).toEqual( 'evergreen' );
		} );
	} );

	it( 'translations chunks can be disabled', async () => {
		app.withConfigEnabled( { 'use-translation-chunks': false } );
		const { request } = await app.run();
		expect( request.context.useTranslationChunks ).toEqual( false );
	} );

	it( 'uses translations chunks when enabled in the config', async () => {
		app.withConfigEnabled( { 'use-translation-chunks': true } );
		const { request } = await app.run();
		expect( request.context.useTranslationChunks ).toEqual( true );
	} );

	it( 'uses translations chunks when enabled in the request flags', async () => {
		const { request } = await app.run( { query: { flags: 'use-translation-chunks' } } );
		expect( request.context.useTranslationChunks ).toEqual( true );
	} );

	it( 'uses translations chunks when specified in the request', async () => {
		const { request } = await app.run( { query: { useTranslationChunks: true } } );
		expect( request.context.useTranslationChunks ).toEqual( true );
	} );

	it( 'sets dashboard according to the request hostname', async () => {
		const { request } = await app.run( {
			request: {
				hostname: 'my.a4a.localhost',
			},
		} );
		expect( request.context.dashboard ).toEqual( 'a4a' );
	} );

	it( 'sets the client ip', async () => {
		const { request } = await app.run( { request: { ip: '192.168.0.1' } } );
		expect( request.context.app.clientIp ).toEqual( '192.168.0.1' );
	} );

	it( 'sets the client ip replacing the ipv6 prefix for ipv4 addresses', async () => {
		const { request } = await app.run( { request: { ip: '::ffff:192.168.0.1' } } );
		expect( request.context.app.clientIp ).toEqual( '192.168.0.1' );
	} );

	it( 'debug mode is disabled by default', async () => {
		const { request } = await app.run();
		expect( request.context.app.isDebug ).toEqual( false );
	} );

	it( 'debug mode is enabled if the query parameter is present', async () => {
		const { request } = await app.run( { request: { query: { debug: true } } } );
		expect( request.context.app.isDebug ).toEqual( true );
	} );

	it( 'debug mode is enabled for development environment', async () => {
		const customApp = await buildApp( 'development' );
		customApp.withServerRender( '' );
		customApp.withMockFilesystem();
		customApp.withEvergreenBrowser();
		const { request } = await customApp.run();
		expect( request.context.app.isDebug ).toEqual( true );
	} );

	it( 'debug mode is enabled for jetpack-cloud-development environment', async () => {
		const customApp = await buildApp( 'jetpack-cloud-development' );
		customApp.withServerRender( '' );
		customApp.withMockFilesystem();
		customApp.withEvergreenBrowser();
		const { request } = await customApp.run();
		expect( request.context.app.isDebug ).toEqual( true );
	} );

	describe( 'with environment wpcalypso', () => {
		let customApp;

		beforeAll( async () => {
			customApp = await buildApp( 'wpcalypso' );
		} );

		beforeEach( () => {
			customApp.withServerRender( '' );
			customApp.withMockFilesystem();
			customApp.withEvergreenBrowser();
		} );

		afterEach( () => {
			customApp.reset();
		} );

		it( 'sets the badge', async () => {
			const { request } = await customApp.run();
			expect( request.context.badge ).toEqual( 'wpcalypso' );
		} );
	} );

	describe( 'on calypso.live', () => {
		let customApp;

		beforeAll( async () => {
			customApp = await buildApp( 'horizon' );
		} );

		beforeEach( () => {
			customApp.withServerRender( '' );
			customApp.withMockFilesystem();
			customApp.withEvergreenBrowser();
		} );

		afterEach( () => {
			customApp.reset();
		} );

		it( 'sets the branch name', async () => {
			const { request } = await customApp.run( {
				request: { hostname: 'hash-abcd1234.calypso.live', query: { branch: 'my-branch' } },
			} );
			expect( request.context.branchName ).toEqual( 'my-branch' );
		} );

		it( 'enables the dev helpers', async () => {
			const { request } = await customApp.run( {
				request: { hostname: 'hash-abcd1234.calypso.live' },
			} );
			expect( request.context ).toMatchObject( {
				accountSettingsHelper: true,
				authHelper: true,
				preferencesHelper: true,
				storeSandboxHelper: true,
			} );
		} );

		it( 'does not enable the dev helpers outside calypso.live', async () => {
			const { request } = await customApp.run();
			expect( request.context.accountSettingsHelper ).toBeFalsy();
			expect( request.context.authHelper ).toBeFalsy();
			expect( request.context.preferencesHelper ).toBeFalsy();
			expect( request.context.storeSandboxHelper ).toBeFalsy();
		} );

		it( 'does not set the branch name outside calypso.live', async () => {
			const { request } = await customApp.run( {
				request: { query: { branch: 'my-branch' } },
			} );
			expect( request.context.branchName ).toBeUndefined();
		} );
	} );

	describe( 'with environment horizon', () => {
		let customApp;

		beforeAll( async () => {
			customApp = await buildApp( 'horizon' );
		} );

		beforeEach( () => {
			customApp.withServerRender( '' );
			customApp.withMockFilesystem();
			customApp.withEvergreenBrowser();
		} );

		afterEach( () => {
			customApp.reset();
		} );

		it( 'sets the badge', async () => {
			const { request } = await customApp.run();
			expect( request.context.badge ).toEqual( 'feedback' );
		} );

		it( 'sets the feedback url', async () => {
			const { request } = await customApp.run();
			expect( request.context.feedbackURL ).toEqual( 'https://horizonfeedback.wordpress.com/' );
		} );
	} );

	describe( 'with environment stage', () => {
		let customApp;

		beforeAll( async () => {
			customApp = await buildApp( 'stage' );
		} );

		beforeEach( () => {
			customApp.withServerRender( '' );
			customApp.withMockFilesystem();
			customApp.withEvergreenBrowser();
		} );

		afterEach( () => {
			customApp.reset();
		} );

		it( 'sets the badge', async () => {
			const { request } = await customApp.run();
			expect( request.context.badge ).toEqual( 'staging' );
		} );
	} );

	describe( 'with environment development', () => {
		let customApp;

		beforeAll( async () => {
			customApp = await buildApp( 'development' );
		} );

		beforeEach( () => {
			customApp.withServerRender( '' );
			customApp.withMockFilesystem();
			customApp.withEvergreenBrowser();
			customApp.withExecCommands( {
				'git rev-parse --abbrev-ref HEAD': 'my-branch',
				'git rev-parse --short HEAD': 'abcd0123',
			} );
		} );

		afterEach( () => {
			customApp.reset();
		} );

		it( 'sets the badge', async () => {
			const { request } = await customApp.run();
			expect( request.context.badge ).toEqual( 'dev' );
		} );

		it( 'sets the branch name', async () => {
			const { request } = await customApp.run();
			expect( request.context.branchName ).toEqual( 'my-branch' );
		} );

		it( 'sets the commit checksum', async () => {
			const { request } = await customApp.run();
			expect( request.context.commitChecksum ).toEqual( 'abcd0123' );
		} );
	} );

	describe( 'with environment jetpack-cloud-stage', () => {
		let customApp;

		beforeAll( async () => {
			customApp = await buildApp( 'jetpack-cloud-stage' );
		} );

		beforeEach( () => {
			customApp.withServerRender( '' );
			customApp.withMockFilesystem();
			customApp.withEvergreenBrowser();
		} );

		afterEach( () => {
			customApp.reset();
		} );

		it( 'sets the badge', async () => {
			const { request } = await customApp.run();
			expect( request.context.badge ).toEqual( 'jetpack-cloud-staging' );
		} );
	} );

	describe( 'with environment jetpack-cloud-development', () => {
		let customApp;

		beforeAll( async () => {
			customApp = await buildApp( 'jetpack-cloud-development' );
		} );

		beforeEach( () => {
			customApp.withServerRender( '' );
			customApp.withMockFilesystem();
			customApp.withEvergreenBrowser();
			customApp.withExecCommands( {
				'git rev-parse --abbrev-ref HEAD': 'my-branch',
				'git rev-parse --short HEAD': 'abcd0123',
			} );
		} );

		afterEach( () => {
			customApp.reset();
		} );

		it( 'sets the badge', async () => {
			const { request } = await customApp.run();
			expect( request.context.badge ).toEqual( 'jetpack-cloud-dev' );
		} );

		it( 'sets the branch name', async () => {
			const { request } = await customApp.run();
			expect( request.context.branchName ).toEqual( 'my-branch' );
		} );

		it( 'sets the commit checksum', async () => {
			const { request } = await customApp.run();
			expect( request.context.commitChecksum ).toEqual( 'abcd0123' );
		} );
	} );

	describe( 'with environment jetpack-cloud-production', () => {
		let customApp;

		beforeAll( async () => {
			customApp = await buildApp( 'jetpack-cloud-production' );
		} );

		beforeEach( () => {
			customApp.withServerRender( '' );
			customApp.withMockFilesystem();
			customApp.withEvergreenBrowser();
		} );

		afterEach( () => {
			customApp.reset();
		} );

		describe( 'Route /manage/signup', () => {
			it( 'redirects logged-out visitors to A4A signup before login', async () => {
				const { response } = await customApp.run( { request: { url: '/manage/signup' } } );
				expect( response.redirect ).toHaveBeenCalledWith(
					302,
					'https://agencies.automattic.com/signup?ref=jetpack-manage'
				);
			} );

			it( 'redirects logged-in visitors too', async () => {
				const { response } = await customApp.run( {
					request: { url: '/manage/signup', cookies: { wordpress_logged_in: true } },
				} );
				expect( response.redirect ).toHaveBeenCalledWith(
					302,
					'https://agencies.automattic.com/signup?ref=jetpack-manage'
				);
			} );

			it( 'redirects the legacy /agency/signup path', async () => {
				const { response } = await customApp.run( { request: { url: '/agency/signup' } } );
				expect( response.redirect ).toHaveBeenCalledWith(
					302,
					'https://agencies.automattic.com/signup?ref=jetpack-manage'
				);
			} );

			it( 'forwards acquisition params and drops everything else', async () => {
				const { response } = await customApp.run( {
					request: {
						url: '/manage/signup',
						query: { ref: 'agencies-lp', utm_source: 'newsletter', foo: 'bar' },
					},
				} );
				expect( response.redirect ).toHaveBeenCalledWith(
					302,
					'https://agencies.automattic.com/signup?ref=agencies-lp&utm_source=newsletter'
				);
			} );
		} );
	} );

	describe( 'with environment dashboard-production', () => {
		let customApp;

		beforeAll( async () => {
			customApp = await buildApp( 'dashboard-production' );
		} );

		beforeEach( () => {
			customApp.withServerRender( '' );
			customApp.withMockFilesystem();
			customApp.withEvergreenBrowser();
		} );

		afterEach( () => {
			customApp.reset();
		} );

		describe( 'Route /signup', () => {
			it( 'redirects the A4A dashboard to the classic signup, keeping the raw query', async () => {
				const { response } = await customApp.run( {
					request: {
						url: '/signup?q=black+friday&a=1&a=2',
						hostname: 'agencies-beta.automattic.com',
					},
				} );
				expect( response.redirect ).toHaveBeenCalledWith(
					302,
					'https://agencies.automattic.com/signup?q=black+friday&a=1&a=2'
				);
			} );

			it( 'does not redirect other dashboards', async () => {
				const { response } = await customApp.run( {
					request: { url: '/signup', hostname: 'my.wordpress.com' },
				} );
				expect( response.redirect ).not.toHaveBeenCalledWith(
					302,
					expect.stringContaining( 'agencies.automattic.com' )
				);
			} );
		} );
	} );
};

const assertSection = ( { url, entry, sectionName, sectionGroup, meta } ) => {
	let app;

	beforeAll( async () => {
		// Building an app is expensive, so we build it once here and set its mocks before each test.
		app = await buildApp( 'production' );
	} );

	beforeEach( () => {
		app.withUrl( url );
		app.withConfigEnabled( { 'use-translation-chunks': true } );
		app.withServerRender( '' );
		app.withMockFilesystem();
		app.withEvergreenBrowser();
	} );

	afterEach( () => {
		app.reset();
	} );

	it( `handles path ${ url } with section "${ sectionName }"`, async () => {
		const { request } = await app.run();
		expect( request.context.sectionName ).toBe( sectionName );
	} );

	it( 'captures the group of the section', async () => {
		const { request } = await app.run();
		expect( request.context.sectionGroup ).toBe( sectionGroup );
	} );

	if ( entry ) {
		it( 'do not set chunkFiles for sections with associated entrypoints for evergreen browsers', async () => {
			const { request } = await app.withEvergreenBrowser().run();
			expect( request.context.chunkFiles ).toEqual( {
				'css.ltr': [],
				'css.rtl': [],
				js: [],
			} );
		} );
	} else {
		it( 'sets chunkFiles for evergreen browsers', async () => {
			const { request } = await app.withEvergreenBrowser().run();
			expect( request.context.chunkFiles ).toEqual( {
				'css.ltr': [ `/calypso/evergreen/${ sectionName }.css` ],
				'css.rtl': [ `/calypso/evergreen/${ sectionName }.rtl.css` ],
				js: [ `/calypso/evergreen/${ sectionName }.js` ],
			} );
		} );
	}

	it( 'renders the section', async () => {
		app.withServerRender( 'output' );

		const { response } = await app.run();

		expect( response.statusCode ).toBe( 200 );
		expect( response.send ).toHaveBeenCalledWith( 'output' );
	} );

	if ( meta ) {
		it( 'appends the section meta tags to the store ones', async () => {
			const existingMeta = { property: 'og:site_name', content: 'WordPress.com' };
			const theStore = {
				dispatch: vi.fn(),
				getState: vi.fn( () => ( { documentHead: { meta: [ existingMeta ] } } ) ),
			};
			app.withReduxStore( theStore );

			await app.run();

			expect( theStore.dispatch ).toHaveBeenCalledWith( {
				type: 'DOCUMENT_HEAD_META_SET',
				meta: [ existingMeta, ...meta ],
			} );
		} );
	}

	describe( 'for authenticated users', () => {
		let theStore;
		let theAction;

		beforeEach( () => {
			theStore = createMockStore();
			theAction = {};

			// This method resets the existing enabled config, we need to re-enable 'use-translation-chunks'.
			app.withAuthenticatedUser();
			app.withConfigEnabled( {
				'wpcom-user-bootstrap': true,
				'use-translation-chunks': true,
			} );
			app.withBootstrapUser( {} );
			app.withReduxStore( theStore );
			app.withSetCurrentAction( theAction );
		} );

		it( 'sets frame options', async () => {
			const { response } = await app.run();
			expect( response.setHeader ).toHaveBeenCalledWith( 'X-Frame-Options', 'SAMEORIGIN' );
		} );

		it( 'sets language revisions for evergreen browsers', async () => {
			app.withEvergreenBrowser();
			const { request } = await app.run();
			expect( request.context.languageRevisions ).toEqual( { es: 1234 } );
		} );

		it( 'gets the redirect url for https requests', async () => {
			await app.run( {
				request: {
					get: vi.fn( ( header ) => ( header === 'X-Forwarded-Proto' ? 'https' : undefined ) ),
				},
			} );
			expect( app.getMocks().login ).toHaveBeenCalledWith( {
				redirectTo: `https://valid.hostname${ url }`,
			} );
		} );

		it.each( [ '/me/security/social-login', '/me/security/social-logins' ] )(
			'returns to %s without the ChatGPT callback when bootstrap authorization expires',
			async ( pathname ) => {
				app.withFailedBootstrapUser( { error: 'authorization_required' } );
				const { response } = await app.run( {
					request: {
						url: pathname + '?service=chatgpt&code=HC&state=SS',
						get: vi.fn( ( header ) => ( header === 'X-Forwarded-Proto' ? 'https' : undefined ) ),
					},
				} );
				expect( app.getMocks().login ).toHaveBeenCalledWith( {
					redirectTo: 'https://valid.hostname' + pathname,
				} );
				expect( response.redirect ).toHaveBeenCalledTimes( 1 );
				// Let the pending locale read finish before mockFs is restored.
				await new Promise( ( resolve ) => setTimeout( resolve, 5 ) );
			}
		);

		it( 'gets the redirect url for http requests', async () => {
			await app.run( {
				request: {
					get: vi.fn( ( header ) => ( header === 'X-Forwarded-Proto' ? 'http' : undefined ) ),
				},
			} );
			expect( app.getMocks().login ).toHaveBeenCalledWith( {
				redirectTo: `http://valid.hostname${ url }`,
			} );
		} );

		it( 'saves the user in the context', async () => {
			const theUser = {};
			app.withBootstrapUser( theUser );

			const { request } = await app.run();

			expect( request.context.user ).toEqual( theUser );
		} );

		it( 'sets the locale in the store', async () => {
			const theUser = {
				localeSlug: 'es',
				localeVariant: 'ES',
			};
			app.withBootstrapUser( theUser );

			const { request } = await app.run();

			expect( request.context.lang ).toEqual( 'es' );
			expect( theStore.dispatch ).toHaveBeenCalledWith( {
				type: 'LOCALE_SET',
				localeSlug: 'es',
				localeVariant: 'ES',
			} );
		} );

		it( 'redirects the user if public API authorization is required', () =>
			// eslint-disable-next-line no-async-promise-executor
			new Promise( async ( done ) => {
				app.withFailedBootstrapUser( { error: 'authorization_required' } );
				app.getMocks().login.mockImplementation( ( { redirectTo } ) => redirectTo );
				// Even after the redirect, it will log the error. Silence the error output to make Jest happy.
				vi.spyOn( console, 'error' ).mockImplementation( () => {} );

				const { response } = await app.run();

				expect( response.redirect ).toHaveBeenCalledWith( `http://valid.hostname${ url }` );

				// The redirects abive will leave the promise in `setUpLocalLanguageRevisions()`
				// pending, and because we are mocking the filesystem, it will fail when we tear down the
				// test and output something to the console. Jest will detect it and show an error because
				// you are not supossed to log anything after the test is done.
				//
				// This timer should give time to that promise to fail within the test.
				setTimeout( done, 5 );
			} ) );
	} );

	describe( 'for anonymous users', () => {
		beforeEach( () => {
			app.withAnonymousUser();
		} );

		it( 'sets frame options', async () => {
			const { response } = await app.run();
			expect( response.setHeader ).toHaveBeenCalledWith( 'X-Frame-Options', 'SAMEORIGIN' );
		} );

		it( 'sets language revisions for evergreen browsers', async () => {
			app.withEvergreenBrowser();
			const { request } = await app.run();
			expect( request.context.languageRevisions ).toEqual( { es: 1234 } );
		} );
	} );

	describe( 'default context', () => {
		assertDefaultContext( { url, entry } );
	} );
};

describe( 'Route /log-in/chatgpt/connector', () => {
	let app;

	const PATH = '/log-in/chatgpt/connector';
	const REFERENCE = 'a'.repeat( 43 );
	const VALID_URL = `${ PATH }?resume=${ REFERENCE }`;
	const CONSENT_URL = `https://public-api.wordpress.com/oauth2-1/authorize/?chatgpt_resume=${ REFERENCE }`;
	const flags = {
		'sign-in-with-chatgpt': true,
		'use-translation-chunks': true,
		'wpcom-user-bootstrap': true,
	};

	beforeAll( async () => {
		// As on WordPress.com, where this section doesn't take /log-in.
		mockSections.disabled = [ 'a8c-for-agencies-auth' ];
		app = await buildApp( 'production' );
		mockSections.disabled = [];
	} );

	beforeEach( () => {
		app.withServerRender( '' );
		app.withMockFilesystem();
		app.withEvergreenBrowser();
		app.withConfigEnabled( flags );
		app.withAuthenticatedUser();
		app.withBootstrapUser( { ID: 42 } );
	} );

	afterEach( () => {
		vi.clearAllMocks();
		app.reset();
	} );

	const visit = ( url ) => app.run( { request: { url } } );

	const LOGIN_PAGE = { section: 'login', redirects: 0, renders: 1 };
	async function getOutcome( url ) {
		const { request, response } = await visit( url );

		return {
			section: request.context.sectionName,
			redirects: response.redirect.mock.calls.length,
			renders: app.getMocks().serverRender.mock.calls.length,
		};
	}

	it( 'sends a verified user to consent without rendering a page', async () => {
		const { response } = await visit( VALID_URL );

		// An empty fragment prevents inheriting the login page's analytics context.
		expect( response.redirect.mock.calls ).toEqual( [ [ 302, CONSENT_URL + '#' ] ] );
		expect( response.setHeader ).toHaveBeenLastCalledWith( 'Cache-Control', 'private, no-store' );
		expect( app.getMocks().serverRender ).not.toHaveBeenCalled();
		expect( app.getMocks().getBootstrappedUser ).toHaveBeenCalledTimes( 1 );
	} );

	it.each( [
		PATH,
		`${ PATH }?resume=short`,
		`${ PATH }?resume=${ encodeURIComponent( CONSENT_URL ) }`,
		`${ VALID_URL }&resume=${ REFERENCE }`,
		`${ VALID_URL }&login_hint=ignored`,
		`${ PATH }?login_hint=ignored&resume=${ REFERENCE }`,
		`${ PATH }/?resume=${ REFERENCE }`,
		`${ PATH }/es?resume=${ REFERENCE }`,
		`/log-in/chatgpt/CONNECTOR?resume=${ REFERENCE }`,
		`/log-in?resume=${ REFERENCE }`,
		`/log-in/chatgpt/callback?resume=${ REFERENCE }`,
	] )( 'renders %s for a verified user', async ( url ) => {
		expect( await getOutcome( url ) ).toEqual( LOGIN_PAGE );
	} );

	it.each( [
		[ 'ChatGPT sign-in is disabled', { 'sign-in-with-chatgpt': false } ],
		[ 'the server does not verify users', { 'wpcom-user-bootstrap': false } ],
	] )( 'renders the page when %s', async ( _, disabled ) => {
		app.withConfigEnabled( { ...flags, ...disabled } );

		expect( await getOutcome( VALID_URL ) ).toEqual( LOGIN_PAGE );
	} );

	it( 'renders the page for a user without an ID', async () => {
		app.withBootstrapUser( {} );

		expect( await getOutcome( VALID_URL ) ).toEqual( LOGIN_PAGE );
	} );

	it( 'leaves a signed-out request to the login route', async () => {
		app.withAnonymousUser();

		const { request, response } = await visit( VALID_URL );

		expect( request.context.sectionName ).toBe( 'login' );
		expect( response.redirect ).not.toHaveBeenCalled();
		expect( app.getMocks().getBootstrappedUser ).not.toHaveBeenCalled();
	} );

	it( 'sends an expired session to log in, not to consent', async () => {
		app.withFailedBootstrapUser( { error: 'authorization_required' } );
		app.getMocks().login.mockReturnValueOnce( '/log-in?redirect_to=here' );

		const { response } = await visit( VALID_URL );
		// Let the pending locale read finish before mockFs is restored.
		await new Promise( ( resolve ) => setTimeout( resolve, 5 ) );

		expect( response.redirect.mock.calls ).toEqual( [ [ '/log-in?redirect_to=here' ] ] );
	} );

	it( 'shows the error page when the user cannot be verified', async () => {
		const consoleError = vi.spyOn( console, 'error' ).mockImplementation( () => {} );
		app.withFailedBootstrapUser( new Error( 'fixture' ) );
		app.withRenderJSX( 'error page' );

		const { response } = await visit( VALID_URL );
		consoleError.mockRestore();

		expect( response.redirect ).not.toHaveBeenCalled();
		expect( response.statusCode ).toBe( 500 );
		expect( response.send ).toHaveBeenCalledWith( 'error page' );
	} );
} );

describe( 'main app', () => {
	let app;

	beforeAll( async () => {
		// Building an app is expensive, so we build it once here and set its mocks before each test.
		app = await buildApp( 'production' );
	} );

	beforeEach( () => {
		app.withConfigEnabled( { 'use-translation-chunks': true } );
		app.withServerRender( '' );
		app.withMockFilesystem();
		app.withEvergreenBrowser();
	} );

	afterEach( async () => {
		vi.clearAllMocks();
		app.reset();
	} );

	describe( 'Middleware loggedInContext', () => {
		it( 'detects if it is a support session based on a header', async () => {
			const { request } = await app.run( {
				request: { get: vi.fn( ( header ) => header === 'x-support-session' ) },
			} );
			expect( request.context.isSupportSession ).toBe( true );
		} );

		it( 'detects if it is a support session based on a cookie', async () => {
			const { request } = await app.run( { request: { cookies: { support_session_id: true } } } );
			expect( request.context.isSupportSession ).toBe( true );
		} );

		it( 'detects if it is logged in based on a cookie', async () => {
			const { request } = await app.run( { request: { cookies: { wordpress_logged_in: true } } } );
			expect( request.context.isLoggedIn ).toBe( true );
		} );
	} );

	describe( 'Route /me/security/qr-login', () => {
		beforeEach( () => {
			app.withConfigEnabled( {
				'wpcom-user-bootstrap': true,
				'use-translation-chunks': true,
			} );
		} );

		afterEach(
			() =>
				new Promise( ( done ) => {
					// Redirects can resolve the request before local language revisions finish reading.
					// Give that setup promise time to settle before mockFs is restored by the outer afterEach.
					setTimeout( done, 5 );
				} )
		);

		it( 'redirects Woo-origin anonymous requests back to the Woo mobile login fallback', async () => {
			app.withAnonymousUser();

			const { response } = await app.run( {
				request: {
					url: '/me/security/qr-login',
					query: {
						origin: 'woocommerce',
						return_to: 'https://woocommerce.com/mobilelogin/',
					},
				},
			} );

			expect( response.redirect ).toHaveBeenCalledWith(
				'https://woocommerce.com/mobilelogin/?wpcom_auth=missing'
			);
		} );

		it( 'ignores unsafe Woo-origin return_to values', async () => {
			app.withAnonymousUser();

			const { response } = await app.run( {
				request: {
					url: '/me/security/qr-login',
					query: {
						origin: 'woocommerce',
						return_to: 'https://evil.example/mobilelogin/',
					},
				},
			} );

			expect( response.redirect ).toHaveBeenCalledWith(
				'https://woocommerce.com/mobilelogin/?wpcom_auth=missing'
			);
		} );

		it( 'redirects stale-auth Woo-origin requests back to the Woo mobile login fallback', async () => {
			app.withAuthenticatedUser();
			app.withFailedBootstrapUser( { error: 'authorization_required' } );

			const { response } = await app.run( {
				request: {
					url: '/me/security/qr-login',
					query: {
						origin: 'woocommerce',
						return_to: 'https://woocommerce.com/mobilelogin/',
					},
				},
			} );

			expect( response.clearCookie ).toHaveBeenCalledWith( 'wordpress_logged_in', {
				path: '/',
				httpOnly: true,
				domain: '.wordpress.com',
			} );
			expect( response.redirect ).toHaveBeenCalledWith(
				'https://woocommerce.com/mobilelogin/?wpcom_auth=missing'
			);
		} );

		it( 'redirects authenticated Woo-origin requests to a URL without return_to', async () => {
			app.withAuthenticatedUser();
			app.withBootstrapUser( {} );
			app.withReduxStore( createMockStore() );
			app.withSetCurrentAction( {} );

			const { response } = await app.run( {
				request: {
					url: '/me/security/qr-login?origin=woocommerce&return_to=https%3A%2F%2Fwoocommerce.com%2Fmobilelogin%2F',
					query: {
						origin: 'woocommerce',
						return_to: 'https://woocommerce.com/mobilelogin/',
					},
				},
			} );

			expect( response.redirect ).toHaveBeenCalledWith(
				'/me/security/qr-login?origin=woocommerce'
			);
		} );
	} );

	describe( 'Route /setup', () => {
		it( 'flags the Playground step with the woocommerce intent for the Woo loader logo', async () => {
			const { request } = await app.run( {
				request: {
					url: '/setup/onboarding/playground?intent=woocommerce',
					query: { intent: 'woocommerce' },
				},
			} );

			expect( request.context.isPlaygroundWoo ).toBe( true );
		} );

		it( 'does not flag the Playground step without the woocommerce intent', async () => {
			const { request } = await app.run( {
				request: { url: '/setup/onboarding/playground' },
			} );

			expect( request.context.isPlaygroundWoo ).toBe( false );
		} );
	} );

	describe( 'Route /sites/:site/:section', () => {
		[
			{ section: 'posts', url: '/posts/my-site' },
			{ section: 'pages', url: '/pages/my-site' },
			{ section: 'sharing', url: '/sharing/my-site' },
			{ section: 'upgrade', url: '/upgrade/my-site' },
			{ section: 'checkout', url: '/checkout/my-site' },
			{ section: 'change-theme', url: '/themes' },
		].forEach( ( { section, url } ) => {
			it( `Redirects from old newdash format (section ${ section })`, async () => {
				const { response } = await app.run( { request: { url: `/sites/my-site/${ section }` } } );
				expect( response.redirect ).toHaveBeenCalledWith( url );
			} );
		} );

		it( 'keeps the rest of the path and the query', async () => {
			const { response } = await app.run( {
				request: { url: '/sites/my-site/posts/drafts?s=x' },
			} );
			expect( response.redirect ).toHaveBeenCalledWith( '/posts/my-site/drafts?s=x' );
		} );

		it( 'redirects a Jetpack site installed in a subdirectory', async () => {
			const { response } = await app.run( {
				request: { url: '/sites/example.com::my_blog/posts' },
			} );
			expect( response.redirect ).toHaveBeenCalledWith( '/posts/example.com::my_blog' );
		} );

		it( 'passes a site it cannot rewrite on instead of redirecting it to itself', async () => {
			const { response } = await app.run( { request: { url: '/sites/a@b/posts' } } );
			expect( response.redirect ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'Route /plans', () => {
		it( 'redirects to login if the request is for jetpack', async () => {
			const { response } = await app.run( {
				request: { url: '/plans', query: { for: 'jetpack' } },
			} );
			expect( response.redirect ).toHaveBeenCalledWith(
				'https://wordpress.com/wp-login.php?redirect_to=https%3A%2F%2Fwordpress.com%2Fplans'
			);
		} );
		it( 'redirects to public pricing page with coupon and ref params', async () => {
			app.withConfigEnabled( {
				'jetpack-cloud/connect': false,
			} );
			const { response } = await app.run( {
				request: { url: '/plans', query: { ref: 'test', coupon: 'test' } },
			} );
			expect( response.redirect ).toHaveBeenCalledWith(
				'https://wordpress.com/pricing/?ref=test&coupon=test'
			);
		} );
	} );

	describe( 'Route /tags and /tag', () => {
		it( 'redirects logged-out visitors to the Discover tags tab', async () => {
			const { response } = await app.run( { request: { url: '/tags' } } );
			expect( response.redirect ).toHaveBeenCalledWith(
				302,
				'/discover/tags?selectedTag=dailyprompt'
			);
		} );

		it( 'carries the tag and locale prefix through the redirect', async () => {
			const { response } = await app.run( { request: { url: '/fr/tag/travel' } } );
			expect( response.redirect ).toHaveBeenCalledWith(
				302,
				'/fr/discover/tags?selectedTag=travel'
			);
		} );

		it( 'drops a locale prefix Calypso does not know', async () => {
			const { response } = await app.run( { request: { url: '/xx/tag/travel' } } );
			expect( response.redirect ).toHaveBeenCalledWith( 302, '/discover/tags?selectedTag=travel' );
		} );

		it( 'does not redirect logged-in users', async () => {
			const { response } = await app.run( {
				request: { url: '/tags', cookies: { wordpress_logged_in: true } },
			} );
			expect( response.redirect ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'Route /reader/notifications', () => {
		it( 'sends the bell no-cookie fallback to the full page when the switch is on', async () => {
			app.withConfigEnabled( { 'notifications/no-cookie-full-page': true } );
			const { response } = await app.run( {
				request: { url: '/reader/notifications', query: { notifications_fallback: '1' } },
			} );
			expect( response.redirect ).toHaveBeenCalledWith(
				302,
				'https://my.wordpress.com/notifications?notifications_fallback=1'
			);
		} );

		it( 'keeps the fallback on Reader Notifications when the switch is off', async () => {
			app.withConfigEnabled( { 'notifications/no-cookie-full-page': false } );
			const { response } = await app.run( {
				request: { url: '/reader/notifications', query: { notifications_fallback: '1' } },
			} );
			expect( response.redirect ).not.toHaveBeenCalled();
		} );

		it( 'keeps other visits on Reader Notifications', async () => {
			app.withConfigEnabled( { 'notifications/no-cookie-full-page': true } );
			const { response } = await app.run( { request: { url: '/reader/notifications' } } );
			expect( response.redirect ).not.toHaveBeenCalled();
		} );

		it( 'keeps a marker the bell never writes on Reader Notifications', async () => {
			app.withConfigEnabled( { 'notifications/no-cookie-full-page': true } );
			const { response } = await app.run( {
				request: { url: '/reader/notifications', query: { notifications_fallback: [ '1', '1' ] } },
			} );
			expect( response.redirect ).not.toHaveBeenCalled();
		} );

		it( 'leaves locale-prefixed addresses alone, as the bell never writes them', async () => {
			app.withConfigEnabled( { 'notifications/no-cookie-full-page': true } );
			const { response } = await app.run( {
				request: { url: '/es/reader/notifications', query: { notifications_fallback: '1' } },
			} );
			expect( response.redirect ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'Reader link-preview tags', () => {
		const metaSetFor = async ( url ) => {
			const theStore = createMockStore();
			app.withReduxStore( theStore );
			await app.run( { request: { url } } );
			return theStore.dispatch.mock.calls.find(
				( [ action ] ) => action.type === 'DOCUMENT_HEAD_META_SET'
			)[ 0 ].meta;
		};

		it.each( [ '/reader', '/reader/', '/es/reader' ] )(
			'gives %s an Open Graph image and keeps it out of search',
			async ( url ) => {
				const meta = await metaSetFor( url );
				expect( meta ).toEqual(
					expect.arrayContaining( [
						{ name: 'robots', content: 'noindex' },
						{ property: 'og:image', content: 'https://s1.wp.com/i/featured/hp-2024-jul.jpg' },
					] )
				);
			}
		);

		it.each( [ '/reader/feeds/123/posts/456', '/es/reader/feeds/123/posts/456' ] )(
			'leaves the landing-page tags off %s',
			async ( url ) => {
				const meta = await metaSetFor( url );
				expect( meta ).toEqual( [ { name: 'robots', content: 'noindex' } ] );
			}
		);
	} );

	describe( 'Route /speed-test-tool', () => {
		it( 'redirects old report links to the localized site speed guide', async () => {
			const { response } = await app.run( {
				request: { url: '/es/speed-test-tool/weekly-report/unsubscribe?url=example.com' },
			} );
			expect( response.redirect ).toHaveBeenCalledWith(
				301,
				'https://wordpress.com/es/support/site-speed/'
			);
		} );
	} );

	describe( 'Route /menus', () => {
		it( 'redirects to menus when there is a site', async () => {
			const { response } = await app.run( { request: { url: '/menus/my-site' } } );
			expect( response.redirect ).toHaveBeenCalledWith( 301, '/customize/menus/my-site' );
		} );

		it( 'redirects to menus when there is not a site', async () => {
			const { response } = await app.run( { request: { url: '/menus' } } );
			expect( response.redirect ).toHaveBeenCalledWith( 301, '/customize/menus/' );
		} );
	} );

	describe( 'Route /domains', () => {
		it( 'redirects from /start/domain-first to /start/domain', async () => {
			const { response } = await app.run( { request: { url: '/start/domain-first' } } );
			expect( response.redirect ).toHaveBeenCalledWith( '/start/domain' );
		} );

		it( 'redirects from /start/domain-first to /start/domain with selected domain', async () => {
			const { response } = await app.run( {
				request: { url: '/start/domain-first', query: { new: 'my-domain.com' } },
			} );
			expect( response.redirect ).toHaveBeenCalledWith( '/start/domain?new=my-domain.com' );
		} );
	} );

	describe( 'Route /domain-services/:action', () => {
		it( 'attaches info to the context form server/render', async () => {
			const { attachBuildTimestamp, attachI18n, attachHead } = app.getMocks();
			await app.run( { request: { url: '/domain-services/renovate' } } );
			expect( attachBuildTimestamp ).toHaveBeenCalled();
			expect( attachI18n ).toHaveBeenCalled();
			expect( attachHead ).toHaveBeenCalled();
		} );

		it( 'adds clientData to the context', async () => {
			app.getMocks().config.clientData = { client: 'data' };
			const { request } = await app.run( { request: { url: '/domain-services/renovate' } } );
			expect( request.context.clientData ).toEqual( { client: 'data' } );
		} );

		it( 'adds domainsLandingData to the context', async () => {
			const { request } = await app.run( {
				request: { url: '/domain-services/renovate', query: { domain: 'test' } },
			} );
			expect( request.context.domainsLandingData ).toEqual( {
				action: 'renovate',
				query: {
					domain: 'test',
				},
			} );
		} );

		it( 'renders domains-landing page', async () => {
			app.withRenderJSX( '<div>page</div>' );
			const { renderJsx } = app.getMocks();
			const { response } = await app.run( {
				request: { url: '/domain-services/renovate', query: { domain: 'test' } },
			} );
			expect( renderJsx ).toHaveBeenCalledWith(
				'domains-landing',
				expect.objectContaining( {
					domainsLandingData: {
						action: 'renovate',
						query: {
							domain: 'test',
						},
					},
				} )
			);
			expect( response.send ).toHaveBeenCalledWith( '<div>page</div>' );
		} );

		describe( 'default context', () => {
			assertDefaultContext( {
				url: '/domain-services/renovate',
				entry: 'entry-domains-landing',
			} );
		} );
	} );

	describe( `Route /home`, () => {
		assertSection( {
			url: '/home',
			sectionName: 'home',
			sectionGroup: 'sites',
		} );
	} );

	describe( `Route /sites`, () => {
		assertSection( {
			url: '/sites',
			sectionName: 'sites-dashboard',
			sectionGroup: 'sites-dashboard',
			meta: [ { name: 'robots', content: 'noindex' } ],
		} );
	} );

	describe( `Route /`, () => {
		assertSection( {
			url: '/',
			sectionName: 'root',
			sectionGroup: 'root',
		} );

		describe( 'redirects', () => {
			beforeEach( () => {
				app.withConfigEnabled( {
					'wpcom-user-bootstrap': true,
					'use-translation-chunks': true,
				} );
				app.withBootstrapUser( {} );
				app.withReduxStore( createMockStore() );
			} );

			afterEach(
				() =>
					new Promise( ( done ) => {
						// The redirects in this section will leave the promise in `setUpLocalLanguageRevisions()`
						// pending, and because we are mocking the filesystem, it will fail when we tear down the
						// test and output something to the console. Jest will detect it and show an error because
						// you are not supossed to log anything after the test is done.
						//
						// This timer should give time to that promise to fail within the test.
						setTimeout( done, 5 );
					} )
			);

			it( 'redirects to stats if reader is disabled', async () => {
				app.withConfigEnabled( { reader: false, stats: true } );
				const { response } = await app.run( { request: { url: '/' } } );
				expect( response.redirect ).toHaveBeenCalledWith( '/stats' );
			} );

			it( 'redirects to search when passing "s" as the query', async () => {
				// eslint-disable-next-line no-async-promise-executor
				const { response } = await app.run( {
					request: {
						url: '/',
						cookies: { wordpress_logged_in: true },
						query: { s: 'my search' },
					},
				} );

				expect( response.redirect ).toHaveBeenCalledWith(
					'https://wordpress.com/discover/search?q=my%20search'
				);
			} );

			it( 'redirects to search when passing "q" as the query', async () => {
				// eslint-disable-next-line no-async-promise-executor
				const { response } = await app.run( {
					request: {
						url: '/',
						cookies: { wordpress_logged_in: true },
						query: { q: 'my search' },
					},
				} );

				expect( response.redirect ).toHaveBeenCalledWith(
					'https://wordpress.com/discover/search?q=my%20search'
				);
			} );

			it( 'redirects to legacy email verification when passing "newuseremail" as the query', async () => {
				// eslint-disable-next-line no-async-promise-executor
				const { response } = await app.run( {
					request: {
						url: '/',
						cookies: { wordpress_logged_in: true },
						query: { newuseremail: 'any value' },
					},
				} );

				expect( response.redirect ).toHaveBeenCalledWith(
					'https://wordpress.com/verify-email/?newuseremail=any%20value'
				);
			} );

			it( 'redirects to legacy accept invite when passing "wpcom-invite-users" in the query', async () => {
				// eslint-disable-next-line no-async-promise-executor
				const { response } = await app.run( {
					request: {
						url: '/',
						cookies: { wordpress_logged_in: true },
						query: { action: 'wpcom-invite-users' },
					},
				} );

				expect( response.redirect ).toHaveBeenCalledWith(
					'https://wordpress.com/accept-invite/?action=wpcom-invite-users'
				);
			} );
		} );
	} );

	describe( `Route deprecated /new`, () => {
		it( 'redirects to start flow', async () => {
			const { response } = await app.run( { request: { url: '/new' } } );
			expect( response.redirect ).toHaveBeenCalledWith( 301, '/start' );
		} );

		it( 'redirects to start flow with locale', async () => {
			const { response } = await app.run( { request: { url: '/new/fr' } } );
			expect( response.redirect ).toHaveBeenCalledWith( 301, '/start/fr' );
		} );
	} );

	describe( 'Route /subscriptions', () => {
		const emailSubscriptionsUrl = 'https://wordpress.com/email-subscriptions';
		const managementSubkey = 'm1-1700000000-abcdef0123456789.reader@example.com';
		const siteSubkey = 'u1-123-1700000000-abcdef0123456789.reader@example.com';
		const staticSubkey = '0123456789abcdef0123456789abcdef.reader@example.com';

		const runLoggedOut = ( url, subkey ) =>
			app.run( { request: { url, cookies: subkey ? { subkey } : {} } } );

		it.each( [ '/subscriptions', '/subscriptions/sites', '/subscriptions/site/456' ] )(
			'lets a management session open %s',
			async ( url ) => {
				const { response } = await runLoggedOut( url, managementSubkey );
				expect( response.redirect ).not.toHaveBeenCalled();
				expect( app.getMocks().serverRender ).toHaveBeenCalled();
			}
		);

		it.each( [
			'/subscriptions/site/123',
			'/subscriptions/site/123/',
			'/subscriptions/site/123/foo',
		] )( "lets an unsubscribe session open its site's page at %s", async ( url ) => {
			const { response } = await runLoggedOut( url, siteSubkey );
			expect( response.redirect ).not.toHaveBeenCalled();
			expect( app.getMocks().serverRender ).toHaveBeenCalled();
		} );

		it.each( [
			'/subscriptions',
			'/subscriptions/sites',
			'/subscriptions/site/456',
			'/subscriptions/site/1234',
			'/subscriptions/site/12',
		] )( 'sends an unsubscribe session for site 123 away from %s', async ( url ) => {
			const { response } = await runLoggedOut( url, siteSubkey );
			expect( response.redirect ).toHaveBeenCalledWith( emailSubscriptionsUrl );
		} );

		it.each( [
			[ 'a static key', staticSubkey ],
			[ 'an unknown prefix', 'x1-123-1700000000-abcdef.reader@example.com' ],
			[ 'an unsubscribe session without a site ID', 'u1-abc-1700000000-abcdef.reader@example.com' ],
			[ 'no cookie', undefined ],
		] )( 'redirects a visitor with %s', async ( label, subkey ) => {
			const { response } = await runLoggedOut( '/subscriptions/site/123', subkey );
			expect( response.redirect ).toHaveBeenCalledWith( emailSubscriptionsUrl );
		} );

		it.each( [
			[ '/subscriptions/sites', 'https://wordpress.com/reader/subscriptions' ],
			[ '/subscriptions/site/456', 'https://wordpress.com/reader/site/subscription/456' ],
		] )( 'sends logged-in visitors from %s to the Reader', async ( url, destination ) => {
			const { response } = await app.run( {
				request: { url, cookies: { wordpress_logged_in: true, subkey: siteSubkey } },
			} );
			expect( response.redirect ).toHaveBeenCalledWith( destination );
		} );
	} );

	describe( 'Route /start/domain-transfer', () => {
		it( 'redirects to /setup/domain-transfer', async () => {
			const { response } = await app.run( { request: { url: '/start/domain-transfer' } } );
			expect( response.redirect ).toHaveBeenCalledWith( 301, '/setup/domain-transfer' );
		} );
	} );

	describe( 'Route /start/launch-site', () => {
		const query = { siteSlug: 'example.wordpress.com' };
		const search = 'siteSlug=example.wordpress.com';

		it( 'redirects to /setup/launch-site with the query', async () => {
			const { response } = await app.run( {
				request: {
					url: '/start/launch-site',
					query: { siteSlug: 'example.wordpress.com', back_to: '/sites' },
				},
			} );
			expect( response.redirect ).toHaveBeenCalledWith(
				302,
				'/setup/launch-site?siteSlug=example.wordpress.com&back_to=%2Fsites'
			);
		} );

		it( 'records the hit without the full query', async () => {
			const { request } = await app.run( {
				request: {
					url: '/start/launch-site/plans-launch',
					query: { siteSlug: 'example.wordpress.com', ref: 'admin-bar', coupon: 'SECRET' },
				},
			} );
			expect( app.getMocks().analytics.tracks.recordEvent ).toHaveBeenCalledWith(
				'calypso_legacy_launch_site_redirect',
				{
					path: '/start/launch-site/plans-launch',
					ref: 'admin-bar',
					query_source: undefined,
					referer: undefined,
					site_slug: 'example.wordpress.com',
					retry: undefined,
					fetch_site: undefined,
					fetch_mode: undefined,
					fetch_user: undefined,
				},
				request
			);
		} );

		it( 'records how the browser navigated to the hit', async () => {
			const headers = {
				Referer: 'https://example.wordpress.com/wp-admin/options-reading.php?settings-updated=1#x',
				'Sec-Fetch-Site': 'cross-site',
				'Sec-Fetch-Mode': 'navigate',
				'Sec-Fetch-User': '?1',
			};
			const { request } = await app.run( {
				request: {
					url: '/start/launch-site/domains-launch',
					query: { ...query, retry: '1' },
					get: vi.fn( ( header ) => headers[ header ] ),
				},
			} );
			expect( app.getMocks().analytics.tracks.recordEvent ).toHaveBeenCalledWith(
				'calypso_legacy_launch_site_redirect',
				expect.objectContaining( {
					referer: 'https://example.wordpress.com/wp-admin/options-reading.php',
					site_slug: 'example.wordpress.com',
					retry: '1',
					fetch_site: 'cross-site',
					fetch_mode: 'navigate',
					fetch_user: '?1',
				} ),
				request
			);
		} );

		it( 'drops a Referer that is not a URL', async () => {
			const { request } = await app.run( {
				request: {
					url: '/start/launch-site',
					query,
					get: vi.fn( ( header ) => ( header === 'Referer' ? 'not a url' : undefined ) ),
				},
			} );
			expect( app.getMocks().analytics.tracks.recordEvent ).toHaveBeenCalledWith(
				'calypso_legacy_launch_site_redirect',
				expect.objectContaining( { referer: undefined } ),
				request
			);
		} );

		it( 'still redirects when tracking throws', async () => {
			app.getMocks().analytics.tracks.recordEvent.mockImplementationOnce( () => {
				throw new Error( 'Fake error' );
			} );
			const { response } = await app.run( { request: { url: '/start/launch-site', query } } );
			expect( response.redirect ).toHaveBeenCalledWith( 302, `/setup/launch-site?${ search }` );
		} );

		it( 'only records string caller hints', async () => {
			const { request } = await app.run( {
				request: {
					url: '/start/launch-site',
					query: { ...query, ref: [ 'a', 'b' ], source: { a: 'b' } },
				},
			} );
			expect( app.getMocks().analytics.tracks.recordEvent ).toHaveBeenCalledWith(
				'calypso_legacy_launch_site_redirect',
				expect.objectContaining( {
					path: '/start/launch-site',
					ref: undefined,
					query_source: undefined,
				} ),
				request
			);
		} );

		it( 'leaves requests without a siteSlug to the signup section, but still records them', async () => {
			const { response } = await app.run( { request: { url: '/start/launch-site' } } );
			expect( response.redirect ).not.toHaveBeenCalledWith( 302, expect.anything() );
			expect( app.getMocks().analytics.tracks.recordEvent ).toHaveBeenCalled();
		} );

		it( 'does not record HEAD requests', async () => {
			await app.run( { request: { url: '/start/launch-site', method: 'HEAD', query } } );
			expect( app.getMocks().analytics.tracks.recordEvent ).not.toHaveBeenCalled();
		} );

		it( 'does not record outside production', async () => {
			const devApp = await buildApp( 'development' );
			devApp.withServerRender( '' );
			devApp.withMockFilesystem();
			devApp.withEvergreenBrowser();
			const { response } = await devApp.run( { request: { url: '/start/launch-site', query } } );
			expect( response.redirect ).toHaveBeenCalledWith( 302, `/setup/launch-site?${ search }` );
			expect( devApp.getMocks().analytics.tracks.recordEvent ).not.toHaveBeenCalled();
		} );

		it( 'drops legacy step and locale segments', async () => {
			const { response } = await app.run( {
				request: { url: '/start/launch-site/domains-launch/es/', query },
			} );
			expect( response.redirect ).toHaveBeenCalledWith( 302, `/setup/launch-site?${ search }` );
		} );

		it( 'leaves flows that only share the prefix alone', async () => {
			const { response } = await app.run( { request: { url: '/start/launch-site-foo' } } );
			expect( response.redirect ).not.toHaveBeenCalledWith( 302, expect.anything() );
		} );
	} );

	describe( 'Retired WooCommerce installer routes', () => {
		it.each( [
			[
				'/start/woocommerce-install',
				{ siteSlug: 'example.com' },
				'/plugins/woocommerce/example.com',
			],
			[ '/start/woocommerce-install/store-address/fr', {}, '/plugins/woocommerce' ],
			[
				'/woocommerce-installation/example.com::shop',
				{},
				'/plugins/woocommerce/example.com::shop',
			],
			[ '/woocommerce-installation', {}, '/plugins/woocommerce' ],
		] )( 'redirects %s to the WooCommerce plugin page', async ( url, query, destination ) => {
			const { response } = await app.run( { request: { url, query } } );
			expect( response.redirect ).toHaveBeenCalledWith( 302, destination );
		} );
	} );

	describe( 'Retired rewind-setup flow', () => {
		it.each( [
			[
				'/start/rewind-setup/',
				{ siteId: '123', siteSlug: 'old-address.example.com' },
				'/settings/jetpack/123',
			],
			[ '/start/rewind-setup/', { siteSlug: 'example.com' }, '/settings/jetpack/example.com' ],
			[ '/start/rewind-setup/rewind-form-creds/fr', {}, '/settings/jetpack' ],
		] )( 'redirects %s to Settings → Jetpack', async ( url, query, destination ) => {
			const { response } = await app.run( { request: { url, query } } );
			expect( response.redirect ).toHaveBeenCalledWith( 302, destination );
		} );
	} );

	describe( 'Retired website-design-services flow', () => {
		it.each( [
			[
				'/start/website-design-services',
				{ siteSlug: 'example.com', back_to: '/home/example.com' },
				'/start/do-it-for-me?siteSlug=example.com&back_to=%2Fhome%2Fexample.com',
			],
			[ '/start/website-design-services/difm-options/es/', {}, '/start/do-it-for-me/es' ],
		] )( 'redirects %s to the DIFM flow', async ( url, query, destination ) => {
			const { response } = await app.run( { request: { url, query } } );
			expect( response.redirect ).toHaveBeenCalledWith( 302, destination );
		} );
	} );

	describe( 'Student flow entry points', () => {
		it.each( [
			[ '/start/student', { ref: 'edu' }, '/setup/student?ref=edu' ],
			[ '/start/student/es/', {}, '/setup/student/es' ],
			[ '/start/student/user/fr', { ref: 'edu' }, '/setup/student/fr?ref=edu' ],
			[ '/checkout/student', { coupon: 'SAVE10' }, '/setup/student?coupon=SAVE10' ],
			[ '/checkout/student', {}, '/setup/student' ],
		] )( 'redirects %s to the Student flow', async ( url, query, destination ) => {
			const { response } = await app.run( { request: { url, query } } );
			expect( response.redirect ).toHaveBeenCalledWith( 302, destination );
		} );
	} );

	describe( 'Route /cspreport', () => {
		let customApp;

		beforeAll( async () => {
			customApp = await buildApp( 'production' );
		} );

		beforeEach( () => {
			customApp.withServerRender( '' );
			customApp.withMockFilesystem();
		} );

		afterEach( () => {
			customApp.reset();
		} );

		it( 'records the event when there is a report', async () => {
			const { response, request } = await app.run( {
				request: {
					method: 'POST',
					url: '/cspreport',
					body: {
						'csp-report': {
							'document-uri': 'https://example.com/foo/bar',
							referrer: 'https://example.com/',
							'violated-directive': 'default-src self',
							'original-policy': 'default-src self; report-uri /cspreport',
							'blocked-uri': 'http://evilhackerscripts.com',
						},
					},
				},
			} );
			expect( response.statusCode ).toBe( 200 );
			expect( app.getMocks().analytics.tracks.recordEvent ).toHaveBeenCalledWith(
				'calypso_csp_report',
				{
					document_uri: 'https://example.com/foo/bar',
					referrer: 'https://example.com/',
					violated_directive: 'default-src self',
					original_policy: 'default-src self; report-uri /cspreport',
					blocked_uri: 'http://evilhackerscripts.com',
				},
				request
			);
		} );

		it( "returns an error when the report can't be parsed or sent", async () => {
			app.getMocks().analytics.tracks.recordEvent.mockImplementation( () => {
				throw new Error( 'Fake error' );
			} );
			const { response } = await app.run( { request: { method: 'POST', url: '/cspreport' } } );
			expect( response.statusCode ).toBe( 500 );
		} );
	} );

	describe( 'Route /browsehappy', () => {
		beforeEach( () => {
			app.withRenderJSX( 'content' );
		} );

		it( 'renders the content', async () => {
			const { response, request } = await app.run( { request: { url: '/browsehappy' } } );

			expect( app.getMocks().renderJsx ).toHaveBeenCalledWith( 'browsehappy', request.context );
			expect( response.send ).toHaveBeenCalledWith( 'content' );
		} );
	} );

	describe( 'Route /support-user', () => {
		beforeEach( () => {
			app.withRenderJSX( 'content' );
			app.withConfigEnabled( { 'wpcom-user-bootstrap': true } );
		} );

		it( 'disables iframe', async () => {
			const { response } = await app.run( { request: { url: '/support-user' } } );
			expect( response.setHeader ).toHaveBeenCalledWith( 'X-Frame-Options', 'DENY' );
		} );

		it( 'renders unauthorized page if wpcom-user-bootstrap is disabled', async () => {
			app.withConfigEnabled( { 'wpcom-user-bootstrap': false } );

			const { response } = await app.run( {
				request: { url: '/support-user', cookies: { wordpress_logged_in: true } },
			} );

			expect( app.getMocks().renderJsx ).toHaveBeenCalledWith( 'support-user' );
			expect( response.send ).toHaveBeenCalledWith( 'content' );
		} );

		it( 'renders unauthorized page for anonymous users', async () => {
			const { response } = await app.run( { request: { url: '/support-user' } } );

			expect( app.getMocks().renderJsx ).toHaveBeenCalledWith( 'support-user' );
			expect( response.send ).toHaveBeenCalledWith( 'content' );
		} );

		it( 'renders unauthorized page for users without flag calypso_support_user', async () => {
			app.withBootstrapUser( { meta: { data: { flags: { active_flags: [] } } } } );

			const { response } = await app.run( {
				request: { url: '/support-user', cookies: { wordpress_logged_in: true } },
			} );

			expect( app.getMocks().renderJsx ).toHaveBeenCalledWith( 'support-user' );
			expect( response.send ).toHaveBeenCalledWith( 'content' );
		} );

		it( 'renders unauthorized page if there is an error bootstrapping the user', async () => {
			app.withFailedBootstrapUser( new Error( 'fake error' ) );

			const { response } = await app.run( {
				request: { url: '/support-user', cookies: { wordpress_logged_in: true } },
			} );

			expect( app.getMocks().renderJsx ).toHaveBeenCalledWith( 'support-user' );
			expect( response.send ).toHaveBeenCalledWith( 'content' );
			expect( response.clearCookie ).toHaveBeenCalledWith( 'wordpress_logged_in', {
				path: '/',
				httpOnly: true,
				domain: '.wordpress.com',
			} );
		} );

		it( 'renders authorized page in development mode', async () => {
			const customApp = await buildApp( 'development' );
			customApp.withRenderJSX( 'content' );
			customApp.withEvergreenBrowser();
			customApp.withMockFilesystem();

			const { response } = await customApp.run( {
				request: {
					url: '/support-user',
					query: {
						support_user: 'user',
						_support_token: 'token',
						support_path: 'path',
					},
				},
			} );

			expect( customApp.getMocks().renderJsx ).toHaveBeenCalledWith( 'support-user', {
				authorized: true,
				supportPath: 'path',
				supportToken: 'token',
				supportUser: 'user',
			} );
			expect( response.send ).toHaveBeenCalledWith( 'content' );
		} );

		it( 'renders authorized page for users with flag calypso_support_user', async () => {
			app.withBootstrapUser( {
				meta: { data: { flags: { active_flags: [ 'calypso_support_user' ] } } },
			} );

			const { response } = await app.run( {
				request: {
					url: '/support-user',
					cookies: { wordpress_logged_in: true },
					query: {
						support_user: 'user',
						_support_token: 'token',
						support_path: 'path',
					},
				},
			} );

			expect( app.getMocks().renderJsx ).toHaveBeenCalledWith( 'support-user', {
				authorized: true,
				supportPath: 'path',
				supportToken: 'token',
				supportUser: 'user',
			} );
			expect( response.send ).toHaveBeenCalledWith( 'content' );
		} );
	} );

	describe( '404 page', () => {
		it( 'returns a 404', async () => {
			app.withRenderJSX( 'content' );

			const { response } = await app.run( { request: { url: '/does-not-exists' } } );

			expect( response.send ).toHaveBeenCalledWith( 'content' );
			expect( response.statusCode ).toBe( 404 );
			expect( app.getMocks().renderJsx ).toHaveBeenCalledWith( '404', {
				entrypoint: {
					'css.ltr': [ '/calypso/evergreen/entry-main.3.min.css' ],
					'css.rtl': [ '/calypso/evergreen/entry-main.4.min.rtl.css' ],
					js: [
						'/calypso/evergreen/entry-main.1.min.js',
						'/calypso/evergreen/entry-main.2.min.js',
					],
				},
			} );
		} );
	} );

	describe( 'Error page', () => {
		const forceError = () => {
			// response.redirect throwing is very unlikely, but it offers the best
			// place to simulate an error in the current implementation of the app
			return app.run( {
				response: {
					redirect: vi.fn( () => {
						throw { error: 'fake error' };
					} ),
				},
			} );
		};

		beforeEach( () => {
			app.withConfigEnabled( {
				'wpcom-user-bootstrap': true,
				'use-translation-chunks': true,
				reader: false,
				stats: true,
			} );
			app.withRenderJSX( 'content' );
			app.withUrl( '/' );

			vi.spyOn( console, 'error' ).mockImplementation( () => {} );
		} );

		it( 'returns a 500', async () => {
			const { response } = await forceError();

			expect( response.send ).toHaveBeenCalledWith( 'content' );
			expect( response.statusCode ).toBe( 500 );
			expect( app.getMocks().renderJsx ).toHaveBeenCalledWith( '500', {
				entrypoint: {
					'css.ltr': [ '/calypso/evergreen/entry-main.3.min.css' ],
					'css.rtl': [ '/calypso/evergreen/entry-main.4.min.rtl.css' ],
					js: [
						'/calypso/evergreen/entry-main.1.min.js',
						'/calypso/evergreen/entry-main.2.min.js',
					],
				},
			} );
		} );

		it( 'logs the error in development mode', async () => {
			const { request } = await forceError();

			expect( request.logger.error ).toHaveBeenCalledWith( { error: 'fake error' } );
		} );
	} );
} );

describe( 'main app outside production', () => {
	let app;

	beforeAll( async () => {
		app = await buildApp( 'wpcalypso' );
	} );

	beforeEach( () => {
		app.withConfigEnabled( { 'use-translation-chunks': true } );
		app.withServerRender( '' );
		app.withMockFilesystem();
		app.withEvergreenBrowser();
	} );

	afterEach( () => {
		vi.clearAllMocks();
		app.reset();
	} );

	it.each( [
		[ 'no cookie', undefined ],
		[ 'a static key', '0123456789abcdef0123456789abcdef.reader@example.com' ],
		[ 'an unsubscribe session', 'u1-123-1700000000-abcdef0123456789.reader@example.com' ],
	] )( 'lets logged-out visitors with %s open /subscriptions/sites', async ( label, subkey ) => {
		const { response } = await app.run( {
			request: { url: '/subscriptions/sites', cookies: subkey ? { subkey } : {} },
		} );
		expect( response.redirect ).not.toHaveBeenCalled();
		expect( app.getMocks().serverRender ).toHaveBeenCalled();
	} );
} );

describe( 'dashboard app', () => {
	let app;

	beforeAll( async () => {
		app = await buildApp( 'dashboard-production' );
	} );

	beforeEach( () => {
		app.withConfigEnabled( { 'use-translation-chunks': true } );
		app.withServerRender( '' );
		app.withMockFilesystem();
		app.withEvergreenBrowser();
		app.withReduxStore( { dispatch: vi.fn(), getState: vi.fn( () => ( {} ) ) } );
	} );

	afterEach( () => {
		vi.clearAllMocks();
		app.reset();
	} );

	it( 'serves the dashboard shell with a 404 for unmatched paths', async () => {
		const { request, response } = await app.run( {
			request: { url: '/does-not-exist', hostname: 'my.wordpress.com' },
		} );

		expect( request.context.sectionName ).toBe( 'dashboard-dotcom' );
		expect( response.statusCode ).toBe( 404 );
		expect( app.getMocks().serverRender ).toHaveBeenCalled();
	} );

	it( 'bumps dashboard-404 for unmatched paths', async () => {
		await app.run( { request: { url: '/does-not-exist', hostname: 'my.wordpress.com' } } );

		expect( app.getMocks().bumpStat ).toHaveBeenCalledWith( 'dashboard-404', '/does-not-exist' );
	} );

	it( 'bumps dashboard-404-probing for paths bots probe', async () => {
		await app.run( { request: { url: '/sitemap.xml', hostname: 'my.wordpress.com' } } );

		expect( app.getMocks().bumpStat ).toHaveBeenCalledWith(
			'dashboard-404-probing',
			'/sitemap.xml'
		);
	} );

	it( 'serves known dashboard routes without a 404', async () => {
		const { request, response } = await app.run( {
			request: { url: '/sites', hostname: 'my.wordpress.com' },
		} );

		expect( request.context.sectionName ).toBe( 'dashboard-dotcom' );
		expect( response.statusCode ).not.toBe( 404 );
		expect( app.getMocks().serverRender ).toHaveBeenCalled();
	} );

	// Logged-out requests skip the dashboard `/start` route anyway, since signup is isomorphic.
	it( 'redirects legacy /start/launch-site ahead of the dashboard signup route', async () => {
		app.withAuthenticatedUser();

		const { response } = await app.run( {
			request: {
				url: '/start/launch-site',
				hostname: 'my.wordpress.com',
				query: { siteSlug: 'example.wordpress.com' },
			},
		} );

		expect( response.redirect ).toHaveBeenCalledWith(
			302,
			'/setup/launch-site?siteSlug=example.wordpress.com'
		);
	} );

	it( 'serves robots.txt that disallows all paths', async () => {
		const { response } = await app.run( {
			request: { url: '/robots.txt', hostname: 'my.wordpress.com' },
		} );

		expect( response.setHeader ).toHaveBeenCalledWith( 'Content-Type', 'text/plain' );
		expect( response.send ).toHaveBeenCalledWith( 'User-agent: *\nDisallow: /\n' );
	} );

	it( 'redirects /wp-login.php to the WordPress.com login, forwarding only redirect_to', async () => {
		app.getMocks().customizeClientDataForRequest.mockReturnValue( {
			wpcom_login_url: 'https://wordpress.com/log-in',
		} );

		const { response } = await app.run( {
			request: {
				url: '/wp-login.php?action=login&redirect_to=https%3A%2F%2Fmy.wordpress.com%2Fsites',
				hostname: 'my.wordpress.com',
				query: { action: 'login', redirect_to: 'https://my.wordpress.com/sites' },
			},
		} );

		expect( response.redirect ).toHaveBeenCalledWith(
			'https://wordpress.com/log-in?redirect_to=https%3A%2F%2Fmy.wordpress.com%2Fsites'
		);
	} );
} );
