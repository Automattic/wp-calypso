import page from '@automattic/calypso-router';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { getCanonicalThemeSlugPath, redirectToLowerCaseThemeSlug } from '../controller';

vi.mock( '@automattic/calypso-router', () => ( {
	default: { redirect: vi.fn() },
} ) );

describe( 'getCanonicalThemeSlugPath', () => {
	test.each( [
		[ '/theme/Russell', '/theme/russell' ],
		[ '/theme/russell', '/theme/russell' ],
		[ '/theme/Russell/setup', '/theme/russell/setup' ],
		[ '/theme/Russell/Support/ExAmple.com', '/theme/russell/Support/ExAmple.com' ],
		[ '/es/theme/Russell', '/es/theme/russell' ],
		[ '/theme/Russell?sync-active-theme=true#Top', '/theme/russell?sync-active-theme=true#Top' ],
		[
			'/theme/TwentyTwentyFour/setup/MySite.com?A=B',
			'/theme/twentytwentyfour/setup/MySite.com?A=B',
		],
	] )( '%s -> %s', ( input, expected ) => {
		expect( getCanonicalThemeSlugPath( input ) ).toBe( expected );
	} );
} );

describe( 'redirectToLowerCaseThemeSlug', () => {
	beforeEach( () => {
		vi.clearAllMocks();
	} );

	test( 'calls next without redirecting when the slug is already lowercase', () => {
		const next = vi.fn();
		redirectToLowerCaseThemeSlug( { path: '/theme/russell', params: {} }, next );
		expect( next ).toHaveBeenCalledTimes( 1 );
		expect( page.redirect ).not.toHaveBeenCalled();
	} );

	test( 'redirects on the client with page.redirect', () => {
		const next = vi.fn();
		redirectToLowerCaseThemeSlug( { path: '/theme/Russell?a=1' }, next );
		expect( page.redirect ).toHaveBeenCalledWith( '/theme/russell?a=1' );
		expect( next ).not.toHaveBeenCalled();
	} );

	test( 'keeps the hash on the client, where the router splits it off the path', () => {
		redirectToLowerCaseThemeSlug( { path: '/theme/Russell?a=1', hash: 'reviews' }, vi.fn() );
		expect( page.redirect ).toHaveBeenCalledWith( '/theme/russell?a=1#reviews' );
	} );

	test( 'redirects on the server with a permanent redirect', () => {
		const next = vi.fn();
		const res = { redirect: vi.fn() };
		redirectToLowerCaseThemeSlug( { path: '/theme/Russell', isServerSide: true, res }, next );
		expect( res.redirect ).toHaveBeenCalledWith( 301, '/theme/russell' );
		expect( page.redirect ).not.toHaveBeenCalled();
		expect( next ).not.toHaveBeenCalled();
	} );
} );
