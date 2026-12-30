import { afterEach, describe, expect, test, vi } from 'vitest';
import { LoggedOutHomePage } from '../../../lib/pages/logged-out-home-page';
import type { Page, Response } from 'playwright';

const HTTP_OK = 200;
const HTTP_BAD_GATEWAY = 502;
const HTTP_NOT_FOUND = 404;

const buildResponse = ( status: number ) =>
	( {
		status: () => status,
		ok: () => status >= 200 && status < 300,
		url: () => 'https://wordpress.com/themes?ref=logged-out-homepage-lp',
	} ) as unknown as Response;

/**
 * A logged-out home page whose "Explore themes" link points at the themes
 * showcase, and whose navigations answer with the given responses in turn.
 */
const buildPage = ( responses: Response[] ) => {
	const goto = vi.fn< ( url: string, options?: unknown ) => Promise< Response | null > >(
		async () => null
	);
	for ( const response of responses ) {
		goto.mockResolvedValueOnce( response );
	}

	const page = {
		goto,
		evaluate: vi.fn( async () => false ),
		waitForTimeout: vi.fn( async () => undefined ),
		url: () => 'https://wordpress.com/',
		getByRole: vi.fn(),
	};
	const locator = {
		waitFor: vi.fn( async () => undefined ),
		getAttribute: vi.fn( async () => '/themes?ref=logged-out-homepage-lp' ),
		page: () => page,
		getByRole: () => locator,
		first: () => locator,
	};
	page.getByRole.mockReturnValue( locator );

	return page;
};

describe( 'LoggedOutHomePage.exploreThemes', () => {
	afterEach( () => {
		vi.restoreAllMocks();
	} );

	// The retry itself is covered by gotoWithRetry's tests; this pins the wiring.
	test( 'backs off and navigates to the themes page again after a 502', async () => {
		const page = buildPage( [ buildResponse( HTTP_BAD_GATEWAY ), buildResponse( HTTP_OK ) ] );
		vi.spyOn( console, 'warn' ).mockImplementation( () => undefined );

		await new LoggedOutHomePage( page as unknown as Page ).exploreThemes();

		expect( page.waitForTimeout.mock.calls ).toEqual( [ [ 5_000 ] ] );
		const themesNavigation = [
			'http://calypso.localhost:3000/themes?ref=logged-out-homepage-lp',
			{ timeout: 60_000, waitUntil: 'domcontentloaded' },
		];
		expect( page.goto.mock.calls ).toEqual( [ themesNavigation, themesNavigation ] );
	} );

	test( 'fails without retrying when the themes page is not found', async () => {
		const page = buildPage( [ buildResponse( HTTP_NOT_FOUND ) ] );

		await expect(
			new LoggedOutHomePage( page as unknown as Page ).exploreThemes()
		).rejects.toThrow( 'Themes page failed to load: 404' );

		expect( page.goto ).toHaveBeenCalledTimes( 1 );
	} );
} );
