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
	waitForSampleContent,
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

	it( 'ends by its deadline when every look stalls', async () => {
		vi.useFakeTimers();
		try {
			get.mockReturnValue( new Promise( () => {} ) );
			let settled = false;
			const waiting = waitForActiveTheme( 'new.wordpress.com', 'pub/assembler' ).then(
				( active ) => {
					settled = true;
					return active;
				}
			);

			await vi.advanceTimersByTimeAsync( 60000 + 100 );
			expect( settled ).toBe( true );
			await expect( waiting ).resolves.toBe( false );
		} finally {
			vi.useRealTimers();
		}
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

describe( 'waitForSampleContent', () => {
	const pendingWith = ( sampleContent?: object ) => ( {
		preview_sites: [
			{ blog_id: 7, sample_content: { status: 'importing' } },
			{ blog_id: '42', ...( sampleContent ? { sample_content: sampleContent } : {} ) },
		],
	} );

	beforeEach( () => {
		get.mockReset();
	} );

	it.each( [ 'imported', 'failed', 'skipped' ] )( 'ends on %s', async ( status ) => {
		get
			.mockResolvedValueOnce( pendingWith( { status: 'queued' } ) )
			.mockRejectedValueOnce( new Error( 'blip' ) )
			.mockResolvedValueOnce( pendingWith( { status: 'importing' } ) )
			.mockResolvedValueOnce( pendingWith( { status } ) );

		await expect( waitForSampleContent( 42, { intervalMs: 0 } ) ).resolves.toBe( status );
		expect( get ).toHaveBeenCalledTimes( 4 );
		expect( get ).toHaveBeenCalledWith( { path: '/wow-funnel/pending', apiNamespace: 'wpcom/v2' } );
	} );

	it( 'stops after its grace looks when no import is coming', async () => {
		get.mockResolvedValue( pendingWith() );

		await expect(
			waitForSampleContent( 42, { intervalMs: 0, graceAttempts: 2 } )
		).resolves.toBeUndefined();
		expect( get ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'waits on an import that shows up within the grace looks', async () => {
		get
			.mockResolvedValueOnce( pendingWith() )
			.mockResolvedValueOnce( pendingWith( { status: 'queued' } ) )
			.mockResolvedValueOnce( pendingWith() )
			.mockResolvedValueOnce( pendingWith( { status: 'imported' } ) );

		await expect( waitForSampleContent( 42, { intervalMs: 0, graceAttempts: 3 } ) ).resolves.toBe(
			'imported'
		);
	} );

	it( 'keeps waiting on an import it has seen, even when a look misses it', async () => {
		get
			.mockResolvedValueOnce( pendingWith( { status: 'queued' } ) )
			.mockResolvedValueOnce( pendingWith() )
			.mockResolvedValueOnce( pendingWith() )
			.mockResolvedValueOnce( pendingWith( { status: 'imported' } ) );

		await expect( waitForSampleContent( 42, { intervalMs: 0 } ) ).resolves.toBe( 'imported' );
		expect( get ).toHaveBeenCalledTimes( 4 );
	} );

	it( 'ends by its deadline when every look stalls', async () => {
		vi.useFakeTimers();
		try {
			get.mockReturnValue( new Promise( () => {} ) );
			let settled = false;
			const waiting = waitForSampleContent( 42, { requestTimeoutMs: 7000 } ).then( ( status ) => {
				settled = true;
				return status;
			} );

			await vi.advanceTimersByTimeAsync( 60000 + 100 );
			expect( settled ).toBe( true );
			await expect( waiting ).resolves.toBeUndefined();
		} finally {
			vi.useRealTimers();
		}
	} );

	it( 'gives up after its attempts, even on a stalled look', async () => {
		get
			.mockReturnValueOnce( new Promise( () => {} ) )
			.mockResolvedValue( pendingWith( { status: 'importing' } ) );

		await expect(
			waitForSampleContent( 42, { intervalMs: 0, maxAttempts: 3, requestTimeoutMs: 5 } )
		).resolves.toBeUndefined();
		expect( get ).toHaveBeenCalledTimes( 3 );
	} );
} );

describe( 'createSiteWithTheme', () => {
	beforeEach( () => {
		vi.mocked( createWowFunnelSite ).mockReset();
		vi.mocked( waitForWowFunnelHandoff ).mockReset();
		get
			.mockReset()
			.mockImplementation( async ( request: unknown ) =>
				typeof request === 'string'
					? { id: 'assembler' }
					: { preview_sites: [ { blog_id: 42, sample_content: { status: 'imported' } } ] }
			);
	} );

	it( 'claims a preview from the fleet with the theme, and waits for it', async () => {
		vi.mocked( createWowFunnelSite ).mockResolvedValue( {
			siteId: 42,
			siteSlug: 'new.wordpress.com',
		} );

		const onApplyingTheme = vi.fn();
		await expect( createSiteWithTheme( 'pub/assembler', { onApplyingTheme } ) ).resolves.toEqual( {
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
		expect( onApplyingTheme ).toHaveBeenCalledAfter( vi.mocked( waitForWowFunnelHandoff ) );
		expect( onApplyingTheme ).toHaveBeenCalledBefore( get );
		expect( get ).toHaveBeenCalledWith( '/sites/new.wordpress.com/themes/mine', {
			apiVersion: '1.1',
		} );
		expect( get ).toHaveBeenCalledWith( {
			path: '/wow-funnel/pending',
			apiNamespace: 'wpcom/v2',
		} );
	} );

	it.each( [
		[ 'dawn', { style_variation: 'dawn' } ],
		[ 'default', {} ],
		[ undefined, {} ],
	] )( 'gives the new site the style variation %s', async ( styleVariation, extraArgs ) => {
		vi.mocked( createWowFunnelSite ).mockResolvedValue( {
			siteId: 42,
			siteSlug: 'new.wordpress.com',
		} );

		await createSiteWithTheme( 'pub/assembler', { styleVariation } );
		expect( vi.mocked( createWowFunnelSite ).mock.calls[ 0 ][ 0 ].funnelArgs ).toStrictEqual( {
			source: 'blank',
			themes: [ 'pub/assembler' ],
			...extraArgs,
		} );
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

	it( 'skips the sample content wait when the theme never became active', async () => {
		vi.mocked( createWowFunnelSite ).mockResolvedValue( {
			siteId: 42,
			siteSlug: 'new.wordpress.com',
		} );
		get.mockImplementation( async ( request: unknown ) =>
			typeof request === 'string' ? { id: 'twentytwentyfive' } : {}
		);
		vi.useFakeTimers();
		try {
			const created = createSiteWithTheme( 'pub/assembler' );
			await vi.runAllTimersAsync();
			await expect( created ).resolves.toEqual( { siteId: 42, siteSlug: 'new.wordpress.com' } );
		} finally {
			vi.useRealTimers();
		}
		expect( get ).not.toHaveBeenCalledWith(
			expect.objectContaining( { path: '/wow-funnel/pending' } )
		);
	} );

	it( 'passes on a refusal', async () => {
		const refusal = Object.assign( new Error( 'You have 10 preview sites.' ), {
			error: 'preview_site_limit_reached',
		} );
		vi.mocked( createWowFunnelSite ).mockRejectedValue( refusal );

		const onApplyingTheme = vi.fn();
		await expect( createSiteWithTheme( 'pub/assembler', { onApplyingTheme } ) ).rejects.toBe(
			refusal
		);
		expect( onApplyingTheme ).not.toHaveBeenCalled();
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
