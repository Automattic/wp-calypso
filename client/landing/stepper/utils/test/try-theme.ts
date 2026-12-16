/**
 * @vitest-environment jsdom
 */
import { type Mock, vi } from 'vitest';
import {
	createAnonymousTryThemeSite,
	createTryThemeSite,
	getRememberedAnonymousTryThemePreview,
	forgetTryThemeSite,
	getRememberedTryThemeSite,
	getTryThemeFailure,
	getTryThemeFallbackUrl,
	getTryThemeFunnelArgs,
	getTryThemeRequest,
	getTryThemeDetails,
	getTryThemeStylesheet,
	toAnonymousTryThemePreview,
	toFramablePreviewUrl,
	toLocalClaimUrl,
	waitForTryThemeInstall,
} from '../try-theme';
import { createWowFunnelSite } from '../wow-funnel-site';

vi.mock( '../wow-funnel-site', () => ( { createWowFunnelSite: vi.fn() } ) );

const mockGet = vi.fn();
const mockPost = vi.fn();
vi.mock( 'calypso/lib/wp', () => ( {
	default: {
		req: {
			get: ( ...args: unknown[] ) => mockGet( ...args ),
			post: ( ...args: unknown[] ) => mockPost( ...args ),
		},
	},
} ) );
vi.mock( '@automattic/calypso-analytics', () => ( {
	getTracksAnonymousUserId: () => 'anon-123',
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
			expect( getTryThemeFailure( { error: 'rest_no_route' } ) ).toBe( 'unavailable' );
			// The anonymous endpoint is wpcom/v2: its errors carry the code as `code`.
			expect( getTryThemeFailure( { code: 'rest_no_route', status: 404 } ) ).toBe( 'unavailable' );
			expect( getTryThemeFailure( { code: 'preview_site_rate_limited', status: 429 } ) ).toBe(
				'rate_limited'
			);
			expect( getTryThemeFailure( { code: 'preview_site_app_unavailable' } ) ).toBe(
				'unavailable'
			);
			expect( getTryThemeFailure( { error: 'preview_site_app_unavailable' } ) ).toBe(
				'unavailable'
			);
			expect( getTryThemeFailure( new Error( 'offline' ) ) ).toBe( 'failed' );
			expect( getTryThemeFailure( undefined ) ).toBe( 'failed' );
		} );
	} );

	describe( 'createAnonymousTryThemeSite', () => {
		const reply = {
			blog_id: 9,
			site_url: 'https://try9.wpcomstaging.com',
			status: 'ready',
			preview_url: 'https://try9.wpcomstaging.com/?share=abc',
			// Relative, so the fixture never expires under the test.
			expires_at: new Date( Date.now() + 60_000 ).toISOString(),
			claim_url: 'https://wordpress.com/setup/claim-preview?site=9',
		};

		it( 'asks for a preview of the theme, tagged for the showcase, and remembers it', async () => {
			mockPost.mockReset().mockResolvedValue( reply );
			const request = { theme: 'assembler', styleVariation: 'dawn' };

			const preview = await createAnonymousTryThemeSite( request );

			expect( mockPost ).toHaveBeenCalledWith(
				{ path: '/wow-funnel/preview-sites/anonymous', apiNamespace: 'wpcom/v2' },
				{
					themes: [ 'pub/assembler' ],
					style_variation: 'dawn',
					entry: 'theme-showcase',
					anon_id: 'anon-123',
				}
			);
			expect( preview ).toMatchObject( {
				blogId: 9,
				status: 'ready',
				previewUrl: 'https://try9.wpcomstaging.com/?share=abc',
				claimUrl: '/setup/claim-preview?site=9',
			} );
			expect( getRememberedAnonymousTryThemePreview( request ) ).toEqual( preview );
			expect( getRememberedAnonymousTryThemePreview( { theme: 'other' } ) ).toBeNull();
		} );

		it( 'forgets a remembered preview once it has expired', async () => {
			mockPost.mockReset().mockResolvedValue( { ...reply, expires_at: '2000-01-01T00:00:00Z' } );
			const request = { theme: 'assembler' };

			await createAnonymousTryThemeSite( request );

			expect( getRememberedAnonymousTryThemePreview( request ) ).toBeNull();
		} );

		it( 'refuses a reply without a claim link', async () => {
			mockPost.mockReset().mockResolvedValue( { ...reply, claim_url: 'javascript:alert(1)' } );

			await expect( createAnonymousTryThemeSite( { theme: 'assembler' } ) ).rejects.toEqual( {
				error: 'invalid_preview_reply',
			} );
		} );
	} );

	describe( 'toAnonymousTryThemePreview', () => {
		it( 'drops a share link that is not https and keeps a setting-up preview', () => {
			expect(
				toAnonymousTryThemePreview(
					{
						blog_id: 3,
						status: 'setting_up',
						preview_url: 'http://x.test',
						claim_url: '/setup/claim-preview?site=3',
					},
					1
				)
			).toMatchObject( {
				blogId: 3,
				status: 'setting_up',
				previewUrl: null,
				claimUrl: '/setup/claim-preview?site=3',
			} );
		} );
	} );

	describe( 'toFramablePreviewUrl', () => {
		it( "frames the preview's own https host, and never wordpress.com or this page", () => {
			expect( toFramablePreviewUrl( 'https://try9.wpcomstaging.com/?share=abc' ) ).toBe(
				'https://try9.wpcomstaging.com/?share=abc'
			);
			expect( toFramablePreviewUrl( 'http://try9.wpcomstaging.com/' ) ).toBeNull();
			expect( toFramablePreviewUrl( 'https://wordpress.com/home' ) ).toBeNull();
			expect( toFramablePreviewUrl( 'https://public-api.wordpress.com/' ) ).toBeNull();
			expect( toFramablePreviewUrl( `${ window.location.origin }/x` ) ).toBeNull();
			expect( toFramablePreviewUrl( null ) ).toBeNull();
		} );
	} );

	describe( 'toLocalClaimUrl', () => {
		it( 'opens a wordpress.com claim link on this host, and nothing that is not https', () => {
			expect( toLocalClaimUrl( 'https://wordpress.com/setup/claim-preview?site=9' ) ).toBe(
				'/setup/claim-preview?site=9'
			);
			expect( toLocalClaimUrl( '/setup/claim-preview?site=9' ) ).toBe(
				'/setup/claim-preview?site=9'
			);
			expect( toLocalClaimUrl( '//evil.test/x' ) ).toBeNull();
			expect( toLocalClaimUrl( 'https://wordpress.com//evil.test/x' ) ).toBeNull();
			expect( toLocalClaimUrl( 'https://wordpress.com/home' ) ).toBeNull();
			expect( toLocalClaimUrl( '/\\evil.test/x' ) ).toBeNull();
			expect( toLocalClaimUrl( 'https://evil.test/setup/claim-preview?site=9' ) ).toBeNull();
			expect( toLocalClaimUrl( 'http://wordpress.com/setup/claim-preview?site=9' ) ).toBeNull();
			expect( toLocalClaimUrl( 'javascript:alert(1)' ) ).toBeNull();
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
