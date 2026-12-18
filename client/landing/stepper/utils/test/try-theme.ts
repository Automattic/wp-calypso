/**
 * @vitest-environment jsdom
 */
import {
	createAnonymousPreviewSite,
	createPreviewSiteGuestLink,
	fetchPreviewSiteOpenStatus,
} from '@automattic/api-core';
import { type Mock, vi } from 'vitest';
import {
	createAnonymousTryThemeSite,
	createTryThemeSite,
	getAnonymousTryThemeGuestUrl,
	isAnonymousTryThemeClosed,
	forgetTryThemeSite,
	getRememberedTryThemeSite,
	getTryThemeFailure,
	getTryThemeFallbackUrl,
	getTryThemeFunnelArgs,
	getTryThemeRequest,
	getTryThemeDetails,
	getTryThemeStylesheet,
	waitForAnonymousTryThemeReady,
	waitForTryThemeInstall,
} from '../try-theme';
import { createWowFunnelSite } from '../wow-funnel-site';

vi.mock( '../wow-funnel-site', () => ( { createWowFunnelSite: vi.fn() } ) );

vi.mock( '@automattic/api-core', () => ( {
	createAnonymousPreviewSite: vi.fn(),
	createPreviewSiteGuestLink: vi.fn(),
	fetchPreviewSiteOpenStatus: vi.fn(),
} ) );

vi.mock( '@automattic/calypso-analytics', () => ( {
	getTracksAnonymousUserId: () => 'anon-123',
} ) );

const mockGet = vi.fn();
vi.mock( 'calypso/lib/wp', () => ( {
	default: {
		req: {
			get: ( ...args: unknown[] ) => mockGet( ...args ),
		},
	},
} ) );

const query = ( search: string ) => new URLSearchParams( search );

describe( 'try-theme', () => {
	beforeEach( () => {
		window.sessionStorage.clear();
		( createWowFunnelSite as Mock ).mockReset();
		mockGet.mockReset().mockResolvedValue( { id: 'assembler', stylesheet: 'pub/assembler' } );
	} );

	describe( 'getTryThemeRequest', () => {
		it( 'reads the theme and style variation', () => {
			expect(
				getTryThemeRequest( query( 'theme=twentytwentyfive&style_variation=evening' ) )
			).toEqual( { theme: 'twentytwentyfive', styleVariation: 'evening' } );
		} );

		it( 'drops a style variation that is not a slug', () => {
			expect( getTryThemeRequest( query( 'theme=assembler&style_variation=%3Cb%3E' ) ) ).toEqual( {
				theme: 'assembler',
			} );
		} );

		it( 'is null without a theme, or with one that is not a slug', () => {
			expect( getTryThemeRequest( query( '' ) ) ).toBeNull();
			expect( getTryThemeRequest( query( 'theme=pub/assembler' ) ) ).toBeNull();
		} );
	} );

	describe( 'getTryThemeFunnelArgs', () => {
		it( 'asks for a blank preview switched to the theme', () => {
			expect( getTryThemeFunnelArgs( 'premium/lather' ) ).toEqual( {
				source: 'blank',
				themes: [ 'premium/lather' ],
			} );
		} );

		it( 'asks for the style variation, but not the default one', () => {
			expect( getTryThemeFunnelArgs( 'pub/assembler', 'dawn' ) ).toEqual( {
				source: 'blank',
				themes: [ 'pub/assembler' ],
				style_variation: 'dawn',
			} );
			expect( getTryThemeFunnelArgs( 'pub/assembler', 'default' ) ).not.toHaveProperty(
				'style_variation'
			);
		} );
	} );

	describe( 'getTryThemeStylesheet', () => {
		it( "reads the theme's stylesheet", async () => {
			mockGet.mockResolvedValue( { id: 'lather', stylesheet: 'premium/lather' } );

			expect( await getTryThemeStylesheet( 'lather' ) ).toBe( 'premium/lather' );
			expect( mockGet ).toHaveBeenCalledWith( '/themes/lather', { apiVersion: '1.2' } );
		} );

		it( 'takes a theme it cannot read, or not on WordPress.com, to be a free one', async () => {
			mockGet.mockRejectedValueOnce( new Error( 'offline' ) );
			expect( await getTryThemeStylesheet( 'assembler' ) ).toBe( 'pub/assembler' );

			mockGet.mockResolvedValueOnce( { stylesheet: 'astra' } );
			expect( await getTryThemeStylesheet( 'astra' ) ).toBe( 'pub/astra' );
		} );
	} );

	describe( 'createAnonymousTryThemeSite', () => {
		it( 'asks for a preview on the theme and opens it by its share link', async () => {
			( createAnonymousPreviewSite as Mock ).mockResolvedValue( {
				blog_id: 9,
				status: 'ready',
				preview_url: 'https://try9.wpcomstaging.com/?share=abc',
				claim_url: 'https://wordpress.com/checkout/try9.wpcomstaging.com?claim_preview=9',
			} );

			await expect( createAnonymousTryThemeSite( { theme: 'assembler' } ) ).resolves.toEqual( {
				blogId: 9,
				url: 'https://try9.wpcomstaging.com/?share=abc',
			} );
			expect( createAnonymousPreviewSite ).toHaveBeenCalledWith( {
				themes: [ 'pub/assembler' ],
				entry: 'theme-showcase',
				anon_id: 'anon-123',
			} );
		} );

		it( 'opens it by its claim link while it is set up, and refuses a reply without an https link', async () => {
			( createAnonymousPreviewSite as Mock ).mockResolvedValue( {
				blog_id: 9,
				status: 'setting_up',
				preview_url: null,
				claim_url: 'https://wordpress.com/checkout/x?claim_preview=9',
			} );
			await expect( createAnonymousTryThemeSite( { theme: 'assembler' } ) ).resolves.toEqual( {
				blogId: 9,
				url: 'https://wordpress.com/checkout/x?claim_preview=9',
			} );

			( createAnonymousPreviewSite as Mock ).mockResolvedValue( {
				blog_id: 9,
				preview_url: 'javascript:alert(1)',
				claim_url: '',
			} );
			await expect( createAnonymousTryThemeSite( { theme: 'assembler' } ) ).rejects.toEqual( {
				error: 'invalid_preview_reply',
			} );
		} );
	} );

	describe( 'isAnonymousTryThemeClosed', () => {
		it( 'is closed without the route, over its limits or out of sites, and not on other refusals', () => {
			expect( isAnonymousTryThemeClosed( { statusCode: 404, error: 'rest_no_route' } ) ).toBe(
				true
			);
			expect( isAnonymousTryThemeClosed( { statusCode: 429 } ) ).toBe( true );
			expect( isAnonymousTryThemeClosed( { statusCode: 503 } ) ).toBe( true );
			expect( isAnonymousTryThemeClosed( { statusCode: 404, error: 'not_found' } ) ).toBe( false );
			expect(
				isAnonymousTryThemeClosed( { statusCode: 400, error: 'preview_site_theme_not_offered' } )
			).toBe( false );
		} );
	} );

	describe( 'waitForAnonymousTryThemeReady', () => {
		const fast = { intervalMs: 0, maxAttempts: 3 };
		const status = ( ready: boolean, site: boolean, theme: boolean ) => ( {
			ready,
			steps: [
				{ key: 'site', done: site },
				{ key: 'theme', done: theme },
				{ key: 'finish', done: ready },
			],
		} );

		beforeEach( () => {
			( fetchPreviewSiteOpenStatus as Mock ).mockReset();
		} );

		it( 'reports the steps until the preview is ready', async () => {
			( fetchPreviewSiteOpenStatus as Mock )
				.mockResolvedValueOnce( status( false, true, false ) )
				.mockResolvedValueOnce( status( true, true, true ) );
			const onSteps = vi.fn();

			await expect( waitForAnonymousTryThemeReady( 9, { onSteps, ...fast } ) ).resolves.toBe(
				'ready'
			);
			expect( fetchPreviewSiteOpenStatus ).toHaveBeenCalledWith( 9 );
			expect( onSteps ).toHaveBeenNthCalledWith( 1, { site: true, theme: false } );
			expect( onSteps ).toHaveBeenNthCalledWith( 2, { site: true, theme: true } );
		} );

		it( 'times out, counting other read errors as not yet', async () => {
			( fetchPreviewSiteOpenStatus as Mock )
				.mockRejectedValueOnce( { statusCode: 500 } )
				.mockResolvedValue( status( false, true, false ) );

			await expect(
				waitForAnonymousTryThemeReady( 9, { onSteps: vi.fn(), ...fast } )
			).resolves.toBe( 'timeout' );
			expect( fetchPreviewSiteOpenStatus ).toHaveBeenCalledTimes( 3 );
		} );

		it( "stops when the status isn't this browser's to read", async () => {
			( fetchPreviewSiteOpenStatus as Mock ).mockRejectedValue( {
				statusCode: 404,
				error: 'preview_site_not_found',
			} );

			await expect(
				waitForAnonymousTryThemeReady( 9, { onSteps: vi.fn(), ...fast } )
			).resolves.toBe( 'unknown' );
			expect( fetchPreviewSiteOpenStatus ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'stops reading once it should not continue', async () => {
			await expect(
				waitForAnonymousTryThemeReady( 9, {
					onSteps: vi.fn(),
					shouldContinue: () => false,
					...fast,
				} )
			).resolves.toBe( 'timeout' );
			expect( fetchPreviewSiteOpenStatus ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'getAnonymousTryThemeGuestUrl', () => {
		it( 'gives the guest link, or none when it is refused', async () => {
			( createPreviewSiteGuestLink as Mock ).mockResolvedValueOnce( {
				guest_url: 'https://try9.wpcomstaging.com/?guest=1',
			} );
			await expect( getAnonymousTryThemeGuestUrl( 9 ) ).resolves.toBe(
				'https://try9.wpcomstaging.com/?guest=1'
			);
			expect( createPreviewSiteGuestLink ).toHaveBeenCalledWith( 9 );

			( createPreviewSiteGuestLink as Mock ).mockRejectedValueOnce( { statusCode: 409 } );
			await expect( getAnonymousTryThemeGuestUrl( 9 ) ).resolves.toBeNull();
		} );
	} );

	describe( 'createTryThemeSite', () => {
		it( 'makes a preview from the fleet and remembers it for the same request', async () => {
			( createWowFunnelSite as Mock ).mockResolvedValue( {
				siteId: 7,
				siteSlug: 'try.wpcomstaging.com',
			} );

			await createTryThemeSite( { theme: 'assembler', styleVariation: 'dark' } );
			expect( createWowFunnelSite ).toHaveBeenLastCalledWith( {
				funnelSlug: 'preview',
				funnelArgs: { source: 'blank', themes: [ 'pub/assembler' ], style_variation: 'dark' },
				fromWfm: true,
				aiLaunchpadEnabled: false,
			} );
			forgetTryThemeSite();
			await createTryThemeSite( { theme: 'assembler' } );

			expect( createWowFunnelSite ).toHaveBeenLastCalledWith( {
				funnelSlug: 'preview',
				funnelArgs: { source: 'blank', themes: [ 'pub/assembler' ] },
				fromWfm: true,
				aiLaunchpadEnabled: false,
			} );
			expect( getRememberedTryThemeSite( { theme: 'assembler' } ) ).toEqual( {
				siteId: 7,
				siteSlug: 'try.wpcomstaging.com',
				stylesheet: 'pub/assembler',
			} );
			expect(
				getRememberedTryThemeSite( { theme: 'assembler', styleVariation: 'dark' } )
			).toBeNull();
			expect( getRememberedTryThemeSite( { theme: 'twentytwentyfive' } ) ).toBeNull();

			forgetTryThemeSite();
			expect( getRememberedTryThemeSite( { theme: 'assembler' } ) ).toBeNull();
		} );

		it( 'remembers nothing when the site is refused', async () => {
			( createWowFunnelSite as Mock ).mockRejectedValue( { error: 'preview_site_limit_reached' } );

			await expect( createTryThemeSite( { theme: 'assembler' } ) ).rejects.toEqual( {
				error: 'preview_site_limit_reached',
			} );
			expect( getRememberedTryThemeSite( { theme: 'assembler' } ) ).toBeNull();
		} );
	} );

	describe( 'waitForTryThemeInstall', () => {
		const site = { siteId: 7, siteSlug: 'try', stylesheet: 'pub/assembler' };
		const pending = ( themes: unknown[] ) => ( {
			pending: false,
			preview_sites: [
				{ blog_id: 3, site_slug: 'other', themes: [ { theme: 'pub/x', status: 'failed' } ] },
				{ blog_id: 7, site_slug: 'try', themes },
			],
		} );
		const fast = { intervalMs: 0, maxAttempts: 3 };

		it( 'waits until the theme is installed and active', async () => {
			mockGet
				.mockResolvedValueOnce( pending( [ { theme: 'pub/assembler', status: 'installing' } ] ) )
				.mockResolvedValueOnce( pending( [ { theme: 'pub/assembler', status: 'installed' } ] ) )
				.mockResolvedValueOnce(
					pending( [ { theme: 'pub/assembler', status: 'installed', active: true } ] )
				);

			expect( await waitForTryThemeInstall( site, fast ) ).toBe( 'active' );
			expect( mockGet ).toHaveBeenCalledWith( {
				path: '/wow-funnel/pending',
				apiNamespace: 'wpcom/v2',
			} );
		} );

		it( "reports a failed install, of this site's theme only", async () => {
			mockGet.mockResolvedValue( pending( [ { theme: 'pub/assembler', status: 'failed' } ] ) );

			expect( await waitForTryThemeInstall( site, fast ) ).toBe( 'failed' );
		} );

		it( 'times out, counting read errors as not yet', async () => {
			mockGet
				.mockRejectedValueOnce( new Error( 'offline' ) )
				.mockResolvedValue( pending( [ { theme: 'pub/assembler', status: 'installing' } ] ) );

			expect( await waitForTryThemeInstall( site, fast ) ).toBe( 'timeout' );
			expect( mockGet ).toHaveBeenCalledTimes( 3 );
		} );
	} );

	describe( 'getTryThemeFailure', () => {
		it( 'tells the limits apart', () => {
			expect(
				getTryThemeFailure( {
					error: 'preview_site_limit_reached',
					message: 'Confirm your email address to create more preview sites.',
				} )
			).toBe( 'unverified_limit' );
			expect(
				getTryThemeFailure( {
					error: 'preview_site_limit_reached',
					message: 'You already have 10 preview sites, the most an account can keep.',
				} )
			).toBe( 'limit' );
			expect( getTryThemeFailure( { error: 'preview_site_rate_limited' } ) ).toBe( 'rate_limited' );
			expect( getTryThemeFailure( { error: 'preview_site_busy' } ) ).toBe( 'rate_limited' );
		} );

		it( 'treats a refused theme or account as unavailable, and anything else as failed', () => {
			expect( getTryThemeFailure( { error: 'invalid_preview_site_theme' } ) ).toBe( 'unavailable' );
			expect( getTryThemeFailure( { error: 'too_many_preview_site_themes' } ) ).toBe(
				'unavailable'
			);
			expect( getTryThemeFailure( { error: 'preview_site_blocked' } ) ).toBe( 'unavailable' );
			expect( getTryThemeFailure( { error: 'preview_site_theme_not_offered' } ) ).toBe(
				'unavailable'
			);
			// wpcom/v2 errors carry the code as `code`.
			expect( getTryThemeFailure( { code: 'preview_site_rate_limited', status: 429 } ) ).toBe(
				'rate_limited'
			);
			expect( getTryThemeFailure( new Error( 'offline' ) ) ).toBe( 'failed' );
			expect( getTryThemeFailure( undefined ) ).toBe( 'failed' );
		} );
	} );

	describe( 'getTryThemeDetails', () => {
		it( "reads the theme's tier with its stylesheet", async () => {
			mockGet
				.mockReset()
				.mockResolvedValue( { stylesheet: 'pub/lather', theme_tier: { slug: 'premium' } } );
			expect( await getTryThemeDetails( 'lather' ) ).toEqual( {
				stylesheet: 'pub/lather',
				tier: 'premium',
			} );

			mockGet.mockReset().mockRejectedValue( new Error( 'down' ) );
			expect( await getTryThemeDetails( 'lather' ) ).toEqual( { stylesheet: 'pub/lather' } );
		} );
	} );

	describe( 'getTryThemeFallbackUrl', () => {
		it( "gives the theme's tier as the showcase's Get started link does", () => {
			expect( getTryThemeFallbackUrl( { theme: 'lather' }, 'premium' ) ).toBe(
				'/start/with-theme?ref=try-theme&theme=lather&theme_type=premium&intervalType=yearly&premium=true'
			);
			expect( getTryThemeFallbackUrl( { theme: 'assembler' }, 'free' ) ).toBe(
				'/start/with-theme?ref=try-theme&theme=assembler&theme_type=free&intervalType=yearly'
			);
			expect( getTryThemeFallbackUrl( { theme: 'tsubaki' }, 'woocommerce' ) ).toBe(
				'/start/with-theme?ref=try-theme&theme=tsubaki&theme_type=bundled&intervalType=yearly'
			);
		} );

		it( 'starts a site with the theme through signup', () => {
			expect( getTryThemeFallbackUrl( { theme: 'assembler', styleVariation: 'dark' } ) ).toBe(
				'/start/with-theme?ref=try-theme&theme=assembler&style_variation=dark'
			);
		} );
	} );
} );
