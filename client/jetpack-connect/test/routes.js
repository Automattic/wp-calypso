import { vi } from 'vitest';
import * as controller from '../controller';
import initJetpackConnect from '../index';

const { registered, makeRoute } = vi.hoisted( () => ( {
	registered: [],
	makeRoute: { current: null },
} ) );

vi.mock( '@automattic/calypso-router', async ( importOriginal ) => {
	const actual = await importOriginal();
	makeRoute.current = ( path ) => new actual.default.Route( path, null, actual.default );
	const page = Object.assign( ( path, ...callbacks ) => registered.push( { path, callbacks } ), {
		redirect: vi.fn(),
	} );
	return { __esModule: true, default: page };
} );
vi.mock( 'calypso/controller', () => ( { makeLayout: vi.fn(), render: vi.fn() } ) );
vi.mock( 'calypso/lib/jetpack/is-jetpack-cloud', () => ( { default: () => false } ) );
vi.mock( 'calypso/my-sites/controller', () => ( { siteSelection: vi.fn() } ) );
vi.mock( 'calypso/my-sites/plans/jetpack-plans', () => ( { default: vi.fn() } ) );
vi.mock( 'calypso/my-sites/plans/jetpack-plans/jetpack-upsell', () => ( {
	jetpackUpsell: vi.fn(),
} ) );
vi.mock( '../controller', () =>
	Object.fromEntries(
		[
			'authorizeOrSignup',
			'connect',
			'credsForm',
			'instructions',
			'loginBeforeJetpackSearch',
			'offerResetContext',
			'offerResetRedirects',
			'partnerCouponRedirects',
			'persistMobileAppFlow',
			'redirectToCloudPricingPage',
			'redirectToLoginIfLoggedOut',
			'redirectToSiteLessCheckout',
			'redirectWithoutLocaleIfLoggedIn',
			'setMasterbar',
			'sso',
		].map( ( name ) => [ name, vi.fn() ] )
	)
);
vi.mock( '../style.scss', () => ( {} ) );

// Mirrors dispatch: the first registered route whose pattern matches handles the path.
function dispatch( path ) {
	for ( const { path: pattern, callbacks } of registered ) {
		const params = {};
		if ( typeof pattern === 'string' && makeRoute.current( pattern ).match( path, params ) ) {
			return { pattern, handler: callbacks[ 0 ], params };
		}
	}
	return null;
}

describe( 'Jetpack SSO routes', () => {
	beforeAll( () => initJetpackConnect() );

	test.each( [
		[ '/jetpack/sso/123456/abcdefghij0123456789' ],
		[ '/jetpack/sso/123456/abcdefghij0123456789?calypso_env=development' ],
	] )( 'passes a numeric site id and nonce from %s', ( path ) => {
		const match = dispatch( path );
		expect( match.handler ).toBe( controller.sso );
		expect( match.params ).toMatchObject( {
			siteId: '123456',
			ssoNonce: 'abcdefghij0123456789',
		} );
	} );

	test.each( [
		[ '/jetpack/sso/1%3Fa%3Db%26/n' ],
		[ '/jetpack/sso/123/n%3Fx' ],
		[ '/jetpack/sso/abc/n' ],
	] )( 'passes no site id or nonce for %s', ( path ) => {
		const match = dispatch( path );
		expect( match.pattern ).toBe( '/jetpack/sso/*' );
		expect( match.handler ).toBe( controller.sso );
		expect( match.params.siteId ).toBeUndefined();
		expect( match.params.ssoNonce ).toBeUndefined();
	} );
} );
