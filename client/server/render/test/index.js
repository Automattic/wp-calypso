import fs from 'fs';
import config from '@automattic/calypso-config';
import { vi } from 'vitest';
import {
	attachI18n,
	customizeClientDataForRequest,
	shouldServerSideRender,
	setShouldServerSideRender,
} from '..';

/**
 * A mutable hashmap that is used to create the current context (i.e. the values set here can be used as return
 * values for some specific methods that are being called). Each test can override these values by calling the remock
 * function.
 * @see remock function for the default values.
 * @type {{ojbect}}
 */
let mockReturnValues = {};

/**
 * Updates the values returned by the mocks. Combines the given parameters with the default ones, such that the the
 * tests can focus on what they really want to change and express that in the code.
 * @see mockReturnValues
 * @param {{object}} newReturnValues A key value set of properties that are combined with the defaults.
 */
function remock( newReturnValues ) {
	mockReturnValues = Object.assign(
		{
			configServerSideRender: true,
		},
		newReturnValues
	);
}

vi.mock( '@automattic/calypso-config', () => {
	const fn = ( key ) => fn.values[ key ];
	fn.values = {};
	fn.isEnabled = ( feature_key ) =>
		feature_key === 'server-side-rendering' ? mockReturnValues.configServerSideRender : false;
	return { ...fn, default: fn };
} );

// Its imports reach `smooch`, which needs `window`. Bundled builds tree-shake that import away.
vi.mock( 'calypso/document/index', () => ( { default: () => null } ) );

const ssrCompatibleContext = {
	section: {
		isomorphic: true,
	},
	layout: 'hello',
	user: null,
	lang: 'en',
};

const ssrEnabledContext = {
	...ssrCompatibleContext,
	serverSideRender: true,
};

const ssrDisabledContext = {
	...ssrCompatibleContext,
	serverSideRender: false,
};

describe( 'shouldServerSideRender', () => {
	beforeEach( () => remock() );

	test( 'feature-flag server-side-render should enable SSR (default behavior)', () => {
		expect( shouldServerSideRender( ssrEnabledContext ) ).toBe( true );
	} );

	test( 'feature-flag server-side-render should disable SSR', () => {
		remock( { configServerSideRender: false } );
		expect( shouldServerSideRender( ssrEnabledContext ) ).toBe( false );
	} );

	test( 'context.serverSideRender should alter the result', () => {
		expect( shouldServerSideRender( ssrCompatibleContext ) ).toBe( false ); // due to undefined
		expect( shouldServerSideRender( ssrEnabledContext ) ).toBe( true );
		expect( shouldServerSideRender( ssrDisabledContext ) ).toBe( false );
	} );

	test( 'context.layout should alter the result', () => {
		expect( shouldServerSideRender( ssrEnabledContext ) ).toBe( true );

		const SsrEnabledContextWithoutLayout = {
			...ssrEnabledContext,
			layout: undefined,
		};
		expect( shouldServerSideRender( SsrEnabledContextWithoutLayout ) ).toBe( false );
	} );

	test( 'context.user should alter the result', () => {
		expect( shouldServerSideRender( ssrEnabledContext ) ).toBe( true );

		const ssrEnabledContextWithUser = {
			...ssrEnabledContext,
			user: {
				name: 'hello-world',
			},
		};
		expect( shouldServerSideRender( ssrEnabledContextWithUser ) ).toBe( false );
	} );

	test( 'non-isomorphic section should disable SSR', () => {
		const ssrNonIsomorphicSectionContext = {
			...ssrEnabledContext,
			section: { isomorphic: false },
		};
		expect( shouldServerSideRender( ssrNonIsomorphicSectionContext ) ).toBe( false );
	} );
} );

describe( 'setShouldServerSideRender', () => {
	test( 'when query is empty, then sets context.serverSideRender to TRUE - and calls next()', () => {
		const next = vi.fn();
		const contextWithoutQueryKeys = {
			query: {},
		};

		setShouldServerSideRender( contextWithoutQueryKeys, next );
		expect( contextWithoutQueryKeys.serverSideRender ).toBe( true );
		expect( next ).toHaveBeenCalledTimes( 1 );
	} );

	test( 'when query has values, then sets context.serverSideRender to FALSE - and calls next()', () => {
		const next = vi.fn();
		const contextWithQueryKeys = {
			query: {
				hello: 'world',
			},
		};

		setShouldServerSideRender( contextWithQueryKeys, next );
		expect( contextWithQueryKeys.serverSideRender ).toBe( false );
		expect( next ).toHaveBeenCalledTimes( 1 );
	} );
} );

describe( 'customizeClientDataForRequest', () => {
	const IMAGE = 'registry.a8c.com/calypso/app:build-123';
	const ENVS = { wpcom: 'calypso', dashboard: 'dashboard' };
	const originalImage = process.env.CALYPSO_LIVE_IMAGE;

	beforeEach( () => {
		process.env.CALYPSO_LIVE_IMAGE = IMAGE;
	} );

	afterEach( () => {
		if ( originalImage === undefined ) {
			delete process.env.CALYPSO_LIVE_IMAGE;
		} else {
			process.env.CALYPSO_LIVE_IMAGE = originalImage;
		}
	} );

	function customize( hostname, values ) {
		config.values = values;
		return customizeClientDataForRequest( { hostname }, {} );
	}

	test( 'adds the image for a flavour that names its calypso.live envs', () => {
		expect(
			customize( 'container-abc.calypso.live', { calypso_live_envs: ENVS } ).calypso_live_image
		).toBe( IMAGE );
	} );

	test( 'leaves out the image for a flavour that names no calypso.live envs', () => {
		expect(
			customize( 'container-abc.calypso.live', { calypso_live_envs: false } )
		).not.toHaveProperty( 'calypso_live_image' );
	} );

	test( 'leaves out the image outside calypso.live and on A4A containers', () => {
		expect( customize( 'horizon.wordpress.com', { calypso_live_envs: ENVS } ) ).not.toHaveProperty(
			'calypso_live_image'
		);
		expect(
			customize( 'container-abc-a4a.calypso.live', { calypso_live_envs: ENVS } )
		).not.toHaveProperty( 'calypso_live_image' );
	} );

	test( 'leaves out an image that is not a build ref', () => {
		process.env.CALYPSO_LIVE_IMAGE = 'registry.a8c.com/calypso/app:commit-abc';
		expect(
			customize( 'container-abc.calypso.live', { calypso_live_envs: ENVS } )
		).not.toHaveProperty( 'calypso_live_image' );
	} );

	const baseClientData = { features: { 'some-feature': true } };

	test( 'enables the dev helpers on calypso.live', () => {
		const clientData = customizeClientDataForRequest(
			{ hostname: 'hash-abcd1234.calypso.live' },
			baseClientData
		);
		expect( clientData.features ).toEqual( {
			'some-feature': true,
			'dev/account-settings-helper': true,
			'dev/auth-helper': true,
			'dev/preferences-helper': true,
			'dev/store-sandbox-helper': true,
		} );
	} );

	test( 'leaves the features unchanged elsewhere', () => {
		const clientData = customizeClientDataForRequest(
			{ hostname: 'wordpress.com' },
			baseClientData
		);
		expect( clientData ).toBe( baseClientData );
	} );
} );

// The manifest cache lives for the whole test file: once a test loads a manifest for a locale,
// later tests get it without a file check. Use a different supported locale in each test.
describe( 'attachI18n', () => {
	const getContext = ( lang ) => ( {
		lang,
		useTranslationChunks: true,
		store: { getState: () => ( {} ) },
		entrypoint: { js: [] },
		chunkFiles: { js: [] },
		languageRevisions: {},
	} );

	beforeEach( () => {
		config.values.i18n_default_locale_slug = 'en';
		vi.spyOn( fs, 'existsSync' ).mockReturnValue( false );
	} );

	afterEach( () => {
		delete config.values.i18n_default_locale_slug;
		vi.restoreAllMocks();
	} );

	test.each( [ 'zz-notalocale', '../../x#' ] )( 'ignores the unsupported locale %s', ( lang ) => {
		const context = getContext( lang );
		attachI18n( context );

		expect( context.i18nLocaleScript ).toBeUndefined();
		expect( context.entrypoint.language ).toBeUndefined();
		expect( fs.existsSync ).not.toHaveBeenCalled();
	} );

	test( 'loads the translations of a supported locale', () => {
		const context = getContext( 'de' );
		attachI18n( context );

		expect( context.i18nLocaleScript ).toMatch( /\/de-v1\.1\.js/ );
		expect( context.entrypoint.language ).toEqual( {} );
		expect( fs.existsSync ).toHaveBeenCalledWith(
			expect.stringMatching( /de-language-manifest\.json$/ )
		);
	} );

	test( 'loads the translation chunks listed in the language manifest', () => {
		fs.existsSync.mockReturnValue( true );
		vi.spyOn( fs, 'readFileSync' ).mockReturnValueOnce(
			JSON.stringify( { translatedChunks: [ 'chunk-a' ], locale: {} } )
		);
		const context = {
			...getContext( 'fr' ),
			entrypoint: { js: [ '/calypso/evergreen/entry-main.min.js' ] },
			chunkFiles: { js: [ '/calypso/evergreen/chunk-a.js', '/calypso/evergreen/chunk-b.js' ] },
		};
		attachI18n( context );

		expect( context.entrypoint.language.manifest ).toMatch( /\/fr-language-manifest\.js$/ );
		expect( context.entrypoint.language.translations ).toEqual( [
			expect.stringMatching( /\/fr-chunk-a\.js$/ ),
		] );
	} );
} );
