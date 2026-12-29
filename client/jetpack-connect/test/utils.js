/**
 * @vitest-environment jsdom
 */

import page from '@automattic/calypso-router';
import { vi } from 'vitest';
import { navigate } from 'calypso/lib/navigate';
import { JPC_PATH_PLANS, JPC_PATH_REMOTE_INSTALL, REMOTE_PATH_AUTH } from '../constants';
import {
	addCalypsoEnvQueryArg,
	authQueryTransformer,
	cleanUrl,
	getRetryAuthUrl,
	getRoleFromScope,
	parseAuthorizationQuery,
	redirect,
} from '../utils';

vi.mock( '@automattic/calypso-config', () => ( {
	default: ( input ) => {
		const lookupTable = {
			env_id: 'mocked-test-env-id',
		};
		if ( input in lookupTable ) {
			return lookupTable[ input ];
		}
		throw new Error( 'Unrecognized input to mocked config' );
	},
} ) );

describe( 'addCalypsoEnvQueryArg', () => {
	test( 'should add config env_id as calypso_env', () => {
		expect( addCalypsoEnvQueryArg( 'http://example.com' ) ).toBe(
			'http://example.com/?calypso_env=mocked-test-env-id'
		);
	} );
} );

describe( 'getRetryAuthUrl', () => {
	test( 'points at the site and keeps the query the site forwards', () => {
		const redirectAfterAuth = 'http://example.com/wp-admin/admin.php?page=my-jetpack';
		const url = new URL(
			getRetryAuthUrl( 'http://example.com', {
				from: 'my_jetpack_header',
				redirectAfterAuth,
				skipPricing: '1',
			} )
		);

		expect( url.origin + url.pathname ).toBe( 'http://example.com/wp-admin/admin.php' );
		expect( Object.fromEntries( url.searchParams ) ).toEqual( {
			page: 'jetpack',
			connect_url_redirect: 'true',
			jetpack_connect_login_redirect: 'true',
			calypso_env: 'mocked-test-env-id',
			from: 'my_jetpack_header',
			redirect_after_auth: redirectAfterAuth,
			skip_pricing: '1',
		} );
	} );
} );

describe( 'cleanUrl', () => {
	test( 'should prepare entered urls for network access', () => {
		const results = [
			{ input: '', expected: '' },
			{ input: 'a', expected: 'http://a' },
			{ input: 'example.com', expected: 'http://example.com' },
			{ input: '  example.com   ', expected: 'http://example.com' },
			{ input: 'http://example.com/', expected: 'http://example.com' },
			{ input: 'eXAmple.com', expected: 'http://example.com' },
			{ input: 'example.com/wp-admin', expected: 'http://example.com' },
		];

		results.forEach( ( { input, expected } ) => expect( cleanUrl( input ) ).toBe( expected ) );
	} );
} );

describe( 'getRoleFromScope', () => {
	test( 'should return role from scope', () => {
		const result = getRoleFromScope( 'role:e8ae7346d1a0f800b64e' );
		expect( result ).toBe( 'role' );
	} );

	test( 'should return null if no role is found', () => {
		const result = getRoleFromScope( ':e8ae7346d1a0f800b64e' );
		expect( result ).toBe( null );
	} );

	test( 'should return null if no hash is found', () => {
		const result = getRoleFromScope( 'role' );
		expect( result ).toBe( null );
	} );

	test( 'should return null if scope is malformed', () => {
		const result = getRoleFromScope( 'rolee8ae7346d1a0f800b64e' );
		expect( result ).toBe( null );
	} );
} );

describe( 'parseAuthorizationQuery', () => {
	const VALID_QUERY = {
		_wp_nonce: 'foobar',
		blogname: 'Just Another WordPress.com Site',
		client_id: '12345',
		close_window_after_login: '0',
		close_window_after_auth: '0',
		home_url: 'https://yourjetpack.blog',
		redirect_uri: 'https://yourjetpack.blog/wp-admin/admin.php',
		scope: 'administrator:34579bf2a3185a47d1b31aab30125d',
		secret: '640fdbd69f96a8ca9e61',
		site: 'https://yourjetpack.blog',
		site_url: 'https://yourjetpack.blog',
		state: '1',
	};

	test( 'should return transformed data on valid input', () => {
		const data = {
			...VALID_QUERY,
			allow_site_connection: '1',
			installed_ext_success: '1',
		};
		const result = parseAuthorizationQuery( data );
		expect( result ).not.toBeNull();
		expect( result ).toMatchSnapshot();
	} );

	test( 'accepts auth_approved but does not pass it on, so it never counts as consent', () => {
		const result = parseAuthorizationQuery( { ...VALID_QUERY, auth_approved: '1' } );
		expect( result ).not.toBeNull();
		expect( result ).not.toHaveProperty( 'authApproved' );
	} );

	test( 'isPopup, closeWindowAfterLogin, closeWindowAfterAuthorize should be true if string is 1', () => {
		const data = {
			_wp_nonce: 'foobar',
			blogname: 'Just Another WordPress.com Site',
			client_id: '12345',
			close_window_after_login: '1',
			close_window_after_auth: '1',
			home_url: 'https://yourjetpack.blog',
			is_popup: '1',
			redirect_uri: 'https://yourjetpack.blog/wp-admin/admin.php',
			scope: 'administrator:34579bf2a3185a47d1b31aab30125d',
			secret: '640fdbd69f96a8ca9e61',
			site: 'https://yourjetpack.blog',
			site_url: 'https://yourjetpack.blog',
			state: '1',
		};
		const result = parseAuthorizationQuery( data );
		expect( result.isPopup ).toBe( true );
		expect( result.closeWindowAfterLogin ).toBe( true );
		expect( result.closeWindowAfterAuthorize ).toBe( true );
	} );

	test( 'isPopup, closeWindowAfterLogin, closeWindowAfterAuthorize should be false if string is not 1', () => {
		const data = {
			_wp_nonce: 'foobar',
			blogname: 'Just Another WordPress.com Site',
			client_id: '12345',
			close_window_after_login: '0',
			close_window_after_auth: '0',
			home_url: 'https://yourjetpack.blog',
			is_popup: 'FALSE',
			redirect_uri: 'https://yourjetpack.blog/wp-admin/admin.php',
			scope: 'administrator:34579bf2a3185a47d1b31aab30125d',
			secret: '640fdbd69f96a8ca9e61',
			site: 'https://yourjetpack.blog',
			site_url: 'https://yourjetpack.blog',
			state: '1',
		};
		const result = parseAuthorizationQuery( data );
		expect( result.isPopup ).toBe( false );
		expect( result.closeWindowAfterLogin ).toBe( false );
		expect( result.closeWindowAfterAuthorize ).toBe( false );
	} );

	test( 'should return null data on valid input', () => {
		expect( parseAuthorizationQuery( {} ) ).toBeNull();
	} );

	test.each( [ 'site', 'site_url', 'home_url' ] )(
		'rejects a %s that is not a web URL',
		( key ) => {
			const data = {
				_wp_nonce: 'foobar',
				blogname: 'Just Another WordPress.com Site',
				client_id: '12345',
				home_url: 'https://yourjetpack.blog',
				redirect_uri: 'https://yourjetpack.blog/wp-admin/admin.php',
				scope: 'administrator:34579bf2a3185a47d1b31aab30125d',
				secret: '640fdbd69f96a8ca9e61',
				site: 'https://yourjetpack.blog',
				site_url: 'https://yourjetpack.blog',
				state: '1',
			};
			expect( parseAuthorizationQuery( data ) ).not.toBeNull();
			expect( parseAuthorizationQuery( { ...data, [ key ]: 'javascript:alert(1)//' } ) ).toBeNull();
		}
	);

	test.each( [
		[ 'falls back to site when home_url is empty', '', 'https://yourjetpack.blog/wp' ],
		[
			'keeps a home_url that differs from site',
			'https://yourjetpack.blog',
			'https://yourjetpack.blog',
		],
	] )( '%s', ( _, homeUrl, expected ) => {
		const result = parseAuthorizationQuery( {
			...VALID_QUERY,
			home_url: homeUrl,
			site: 'https://yourjetpack.blog/wp',
		} );
		expect( result ).not.toBeNull();
		expect( result.homeUrl ).toBe( expected );
	} );

	test( 'still rejects a missing home_url', () => {
		const query = { ...VALID_QUERY };
		delete query.home_url;
		expect( parseAuthorizationQuery( query ) ).toBeNull();
	} );

	test( 'only falls back for an empty home_url, not a blank one', () => {
		expect( parseAuthorizationQuery( { ...VALID_QUERY, home_url: ' ' } ) ).toBeNull();
	} );
} );

describe( 'authQueryTransformer plugins param', () => {
	const baseQuery = {
		_wp_nonce: 'foobar',
		blogname: 'Test Site',
		client_id: '12345',
		home_url: 'https://example.com',
		redirect_uri: 'https://example.com/wp-admin/admin.php',
		scope: 'administrator:abc123',
		secret: '640fdbd69f96a8ca',
		site: 'https://example.com',
		site_url: 'https://example.com',
		state: '1',
	};

	test( 'should parse comma-separated plugins into an array', () => {
		const result = authQueryTransformer( { ...baseQuery, plugins: 'jetpack,jetpack-boost' } );
		expect( result.plugins ).toEqual( [ 'jetpack', 'jetpack-boost' ] );
	} );

	test( 'should return a single-element array for a single plugin', () => {
		const result = authQueryTransformer( { ...baseQuery, plugins: 'jetpack-social' } );
		expect( result.plugins ).toEqual( [ 'jetpack-social' ] );
	} );

	test.each( [
		[ 'wpcom_migration', [ 'wpcom-migration', 'jetpack' ] ],
		[ 'jetpack-connector', [ 'jetpack' ] ],
	] )( 'keeps the raw plugins and filters connectorPlugins for from=%s', ( from, expected ) => {
		const result = authQueryTransformer( {
			...baseQuery,
			from,
			plugins: 'wpcom-migration,jetpack',
		} );
		expect( result.plugins ).toEqual( [ 'wpcom-migration', 'jetpack' ] );
		expect( result.connectorPlugins ).toEqual( expected );
	} );

	test( 'should return an empty array when plugins is not provided', () => {
		const result = authQueryTransformer( baseQuery );
		expect( result.plugins ).toEqual( [] );
	} );
} );

vi.mock( 'calypso/lib/navigate', () => ( {
	navigate: vi.fn(),
} ) );

vi.mock( '@automattic/calypso-router', () =>
	( ( m ) => ( { ...m, default: m } ) )( {
		redirect: vi.fn(),
	} )
);

describe( 'redirect', () => {
	beforeEach( () => {
		navigate.mockReset();
		page.redirect.mockReset();
	} );
	test( 'should fire redirect', () => {
		const results = [
			{ type: 'plans_selection', url: 'example.com', expected: JPC_PATH_PLANS + '/example.com' },
			{ type: 'remote_install', url: 'example.com', expected: JPC_PATH_REMOTE_INSTALL },
			{
				type: 'install_instructions',
				url: 'example.com',
				expected: '/jetpack/connect/instructions?url=example.com',
			},
			{
				type: 'remote_auth',
				url: 'example.com',
				expected: decodeURI( addCalypsoEnvQueryArg( 'example.com' + REMOTE_PATH_AUTH ) ),
			},
		];

		results.forEach( ( { type, url, expected } ) =>
			expect( redirect( type, url ) ).toBe( expected )
		);
	} );

	test( 'external redirect should be called once during remote authorization', () => {
		redirect( 'remote_auth', 'example.com' );
		expect( navigate ).toHaveBeenCalledTimes( 1 );
	} );

	test( 'should redirect once', () => {
		redirect( 'plans_selection', 'example.com' );
		expect( page.redirect ).toHaveBeenCalledTimes( 1 );
		page.redirect.mockReset();

		redirect( 'remote_install', 'example.com' );
		expect( page.redirect ).toHaveBeenCalledTimes( 1 );
		page.redirect.mockReset();

		redirect( 'install_instructions', 'example.com' );
		expect( page.redirect ).toHaveBeenCalledTimes( 1 );
	} );
} );
