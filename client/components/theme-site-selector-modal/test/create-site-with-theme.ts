/**
 * @vitest-environment jsdom
 */
import { vi } from 'vitest';
import { waitForWowFunnelHandoff } from 'calypso/landing/stepper/utils/wow-funnel';
import { createWowFunnelSite } from 'calypso/landing/stepper/utils/wow-funnel-site';
import wpcom from 'calypso/lib/wp';
import {
	canCreateSiteWithTheme,
	createSiteWithTheme,
	getCreateSiteWithThemeErrorMessage,
	waitForActiveTheme,
} from '../create-site-with-theme';

vi.mock( 'calypso/landing/stepper/utils/wow-funnel-site', () => ( {
	createWowFunnelSite: vi.fn(),
} ) );
vi.mock( 'calypso/landing/stepper/utils/wow-funnel', () => ( {
	waitForWowFunnelHandoff: vi.fn(),
} ) );
vi.mock( 'calypso/lib/wp', () => ( { default: { req: { get: vi.fn() } } } ) );

const get = vi.mocked( wpcom.req.get );

describe( 'canCreateSiteWithTheme', () => {
	it.each( [
		[ 'pub/assembler', 'free', true ],
		[ 'premium/makoney', 'premium', false ],
		[ 'pub/assembler', 'premium', false ],
		[ 'pub/assembler', undefined, false ],
		[ 'twentytwentyfour', 'community', false ],
		[ undefined, 'free', false ],
	] )( '%s on the %s tier: %s', ( stylesheet, tier, expected ) => {
		expect( canCreateSiteWithTheme( stylesheet, tier ) ).toBe( expected );
	} );
} );

describe( 'waitForActiveTheme', () => {
	beforeEach( () => {
		get.mockReset();
	} );

	it( 'resolves once the theme is the active one', async () => {
		get
			.mockRejectedValueOnce( new Error( 'not yet' ) )
			.mockResolvedValueOnce( { id: 'twentytwentyfive' } )
			.mockResolvedValueOnce( { id: 'assembler' } );

		await expect(
			waitForActiveTheme( 'new.wordpress.com', 'pub/assembler', { intervalMs: 0 } )
		).resolves.toBe( true );
		expect( get ).toHaveBeenCalledTimes( 3 );
		expect( get ).toHaveBeenCalledWith( '/sites/new.wordpress.com/themes/mine', {
			apiVersion: '1.1',
		} );
	} );

	it( 'counts a stalled look as "not yet", and still gives up', async () => {
		get.mockReturnValue( new Promise( () => {} ) );

		await expect(
			waitForActiveTheme( 'new.wordpress.com', 'pub/assembler', {
				intervalMs: 0,
				maxAttempts: 2,
				requestTimeoutMs: 5,
			} )
		).resolves.toBe( false );
		expect( get ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'gives up after its attempts', async () => {
		get.mockResolvedValue( { id: 'twentytwentyfive' } );

		await expect(
			waitForActiveTheme( 'new.wordpress.com', 'pub/assembler', {
				intervalMs: 0,
				maxAttempts: 3,
			} )
		).resolves.toBe( false );
		expect( get ).toHaveBeenCalledTimes( 3 );
	} );
} );

describe( 'createSiteWithTheme', () => {
	beforeEach( () => {
		vi.mocked( createWowFunnelSite ).mockReset();
		vi.mocked( waitForWowFunnelHandoff ).mockReset();
		get.mockReset().mockResolvedValue( { id: 'assembler' } );
	} );

	it( 'claims a preview from the fleet with the theme, and waits for it', async () => {
		vi.mocked( createWowFunnelSite ).mockResolvedValue( {
			siteId: 42,
			siteSlug: 'new.wordpress.com',
		} );

		await expect( createSiteWithTheme( 'pub/assembler' ) ).resolves.toEqual( {
			siteId: 42,
			siteSlug: 'new.wordpress.com',
		} );
		expect( createWowFunnelSite ).toHaveBeenCalledWith( {
			funnelSlug: 'preview',
			funnelArgs: { source: 'blank', themes: [ 'pub/assembler' ] },
			fromWfm: true,
			aiLaunchpadEnabled: false,
		} );
		expect( waitForWowFunnelHandoff ).toHaveBeenCalledWith(
			'new.wordpress.com',
			expect.any( Object )
		);
		expect( get ).toHaveBeenCalled();
	} );

	it( 'still opens the site when the hand-off wait runs out', async () => {
		vi.mocked( createWowFunnelSite ).mockResolvedValue( {
			siteId: 42,
			siteSlug: 'new.wordpress.com',
		} );
		vi.mocked( waitForWowFunnelHandoff ).mockRejectedValue( new Error( 'timeout' ) );

		await expect( createSiteWithTheme( 'pub/assembler' ) ).resolves.toEqual( {
			siteId: 42,
			siteSlug: 'new.wordpress.com',
		} );
	} );

	it( 'still opens the site when a hand-off request never answers', async () => {
		vi.mocked( createWowFunnelSite ).mockResolvedValue( {
			siteId: 42,
			siteSlug: 'new.wordpress.com',
		} );
		vi.mocked( waitForWowFunnelHandoff ).mockReturnValue( new Promise( () => {} ) );

		await expect( createSiteWithTheme( 'pub/assembler', { handoffWaitMs: 5 } ) ).resolves.toEqual( {
			siteId: 42,
			siteSlug: 'new.wordpress.com',
		} );
		const { signal, totalTimeoutSeconds } =
			vi.mocked( waitForWowFunnelHandoff ).mock.calls[ 0 ][ 1 ] ?? {};
		expect( signal?.aborted ).toBe( true );
		expect( totalTimeoutSeconds ).toBe( 0.005 );
	} );

	it( 'passes on a refusal', async () => {
		const refusal = Object.assign( new Error( 'You have 10 preview sites.' ), {
			error: 'preview_site_limit_reached',
		} );
		vi.mocked( createWowFunnelSite ).mockRejectedValue( refusal );

		await expect( createSiteWithTheme( 'pub/assembler' ) ).rejects.toBe( refusal );
		expect( waitForWowFunnelHandoff ).not.toHaveBeenCalled();
	} );
} );

describe( 'getCreateSiteWithThemeErrorMessage', () => {
	it( "shows the server's reason", () => {
		expect( getCreateSiteWithThemeErrorMessage( { message: 'You have 10 preview sites.' } ) ).toBe(
			'You have 10 preview sites.'
		);
	} );

	it( 'has none for its own failure or no message', () => {
		expect(
			getCreateSiteWithThemeErrorMessage( new Error( 'Failed to create WoW funnel site' ) )
		).toBeUndefined();
		expect( getCreateSiteWithThemeErrorMessage( undefined ) ).toBeUndefined();
	} );
} );
