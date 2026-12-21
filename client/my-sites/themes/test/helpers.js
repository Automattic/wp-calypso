import { vi } from 'vitest';
import {
	canTryTheme,
	getTryThemeUrl,
	interlaceThemes,
	localizeThemesPath,
	shouldEnableThemesColorScheme,
} from 'calypso/my-sites/themes/helpers';

vi.mock( 'calypso/lib/analytics/ga', () => ( {
	gaRecordEvent: vi.fn(),
} ) );

vi.mock( 'calypso/components/theme-tier/constants', () => ( {
	THEME_TIERS: {
		free: {},
		premium: {},
		business: {},
		community: {},
	},
} ) );

describe( 'helpers', () => {
	describe( 'interlaceThemes', () => {
		const wpComThemes = [ { id: 'wpcom-theme-1' }, { id: 'wpcom-theme-2' } ];
		const wpOrgThemes = [ { id: 'wporg-theme-1' }, { id: 'wporg-theme-2' } ];

		test( 'includes WP.org themes after WP.com themes when searching a term', () => {
			const interlacedThemes = interlaceThemes( wpComThemes, wpOrgThemes, 'test', true );
			expect( interlacedThemes ).toEqual( [
				{ id: 'wpcom-theme-1' },
				{ id: 'wpcom-theme-2' },
				{ id: 'wporg-theme-1' },
				{ id: 'wporg-theme-2' },
			] );
		} );

		test( 'does not include WP.org themes when not searching a term', () => {
			const interlacedThemes = interlaceThemes( wpComThemes, wpOrgThemes, null, true );
			expect( interlacedThemes ).toEqual( [ { id: 'wpcom-theme-1' }, { id: 'wpcom-theme-2' } ] );
		} );

		test( 'does not include WP.org themes if the last page of WP.com themes has not been reached', () => {
			const interlacedThemes = interlaceThemes( wpComThemes, wpOrgThemes, 'test', false );
			expect( interlacedThemes ).toEqual( [ { id: 'wpcom-theme-1' }, { id: 'wpcom-theme-2' } ] );
		} );

		test( 'returns exact matching WP.com theme as first result', () => {
			const interlacedThemes = interlaceThemes( wpComThemes, wpOrgThemes, 'wpcom-theme-2', true );
			expect( interlacedThemes[ 0 ] ).toEqual( { id: 'wpcom-theme-2' } );
		} );

		test( 'returns exact matching WP.org theme as first result', () => {
			const interlacedThemes = interlaceThemes( wpComThemes, wpOrgThemes, 'wporg-theme-2', true );
			expect( interlacedThemes[ 0 ] ).toEqual( { id: 'wporg-theme-2' } );
		} );

		test( 'Uses the WP.org theme order as-is', () => {
			const wpOrgClassicAndBlockThemes = [
				{ id: 'wporg-classic-theme' },
				{
					id: 'wporg-block-theme',
					taxonomies: { theme_feature: [ { slug: 'full-site-editing' } ] },
				},
			];
			const interlacedThemes = interlaceThemes(
				wpComThemes,
				wpOrgClassicAndBlockThemes,
				'test',
				true
			);
			expect( interlacedThemes[ 2 ].id ).toEqual( 'wporg-classic-theme' );
			expect( interlacedThemes[ 3 ].id ).toEqual( 'wporg-block-theme' );
		} );
	} );

	describe( 'shouldEnableThemesColorScheme', () => {
		test( 'enables the themes color scheme for logged-in users on legacy non-site routes', () => {
			expect(
				shouldEnableThemesColorScheme( {
					isSiteRoute: false,
					isLoggedIn: true,
				} )
			).toBe( true );
		} );

		test( 'does not enable the themes color scheme for logged-out users', () => {
			expect(
				shouldEnableThemesColorScheme( {
					isSiteRoute: false,
					isLoggedIn: false,
				} )
			).toBe( false );
		} );

		test( 'does not enable the themes color scheme on site routes', () => {
			expect(
				shouldEnableThemesColorScheme( {
					isSiteRoute: true,
					isLoggedIn: true,
				} )
			).toBe( false );
		} );
	} );

	describe( 'canTryTheme', () => {
		it( 'allows WordPress.com themes in the free, personal and premium tiers', () => {
			expect( canTryTheme( 'pub/issue', 'free' ) ).toBe( true );
			expect( canTryTheme( 'pub/quennell', 'personal' ) ).toBe( true );
			expect( canTryTheme( 'pub/lather', 'premium' ) ).toBe( true );
			expect( canTryTheme( 'premium/lather', 'premium' ) ).toBe( true );
		} );

		it( 'refuses other tiers and themes from elsewhere', () => {
			expect( canTryTheme( 'solarone', 'partner' ) ).toBe( false );
			expect( canTryTheme( 'pub/course', 'sensei' ) ).toBe( false );
			expect( canTryTheme( 'pub/tsubaki', 'woocommerce' ) ).toBe( false );
			expect( canTryTheme( 'pub/issue', 'community' ) ).toBe( false );
			expect( canTryTheme( 'issue', 'free' ) ).toBe( false );
			expect( canTryTheme( 'pubx/issue', 'free' ) ).toBe( false );
			expect( canTryTheme( undefined, 'free' ) ).toBe( false );
			expect( canTryTheme( 'pub/issue', undefined ) ).toBe( false );
		} );
	} );

	describe( 'getTryThemeUrl', () => {
		const issue = { id: 'issue', stylesheet: 'pub/issue', theme_tier: { slug: 'free' } };

		it( 'starts a site with a free WordPress.com theme in the try-theme flow', () => {
			expect( getTryThemeUrl( issue ) ).toBe( '/setup/try-theme?theme=issue' );
			expect( getTryThemeUrl( issue, 'antique' ) ).toBe(
				'/setup/try-theme?theme=issue&style_variation=antique'
			);
		} );

		it( 'starts a site with a personal or premium WordPress.com theme too', () => {
			expect(
				getTryThemeUrl( {
					id: 'lather',
					stylesheet: 'pub/lather',
					theme_tier: { slug: 'premium' },
				} )
			).toBe( '/setup/try-theme?theme=lather' );
			expect(
				getTryThemeUrl( {
					id: 'lather',
					stylesheet: 'premium/lather',
					theme_tier: { slug: 'premium' },
				} )
			).toBe( '/setup/try-theme?theme=lather' );
			expect( getTryThemeUrl( { ...issue, theme_tier: { slug: 'personal' } } ) ).toBe(
				'/setup/try-theme?theme=issue'
			);
		} );

		it( 'leaves partner, bundled and community themes to signup', () => {
			expect(
				getTryThemeUrl( {
					id: 'solarone',
					stylesheet: 'solarone',
					theme_tier: { slug: 'partner' },
				} )
			).toBeNull();
			expect(
				getTryThemeUrl( { id: 'course', stylesheet: 'pub/course', theme_tier: { slug: 'sensei' } } )
			).toBeNull();
			expect( getTryThemeUrl( { ...issue, theme_tier: { slug: 'community' } } ) ).toBeNull();
			expect( getTryThemeUrl( { ...issue, stylesheet: undefined } ) ).toBeNull();
			expect( getTryThemeUrl( { ...issue, retired: true } ) ).toBeNull();
			expect( getTryThemeUrl( undefined ) ).toBeNull();
		} );
	} );

	describe( 'localizeThemesPath', () => {
		it( 'gives a logged-out visitor the try-theme flow in their language, as a query arg Stepper keeps', () => {
			expect( localizeThemesPath( '/setup/try-theme?theme=issue', 'es' ) ).toBe(
				'/setup/try-theme?theme=issue&locale=es'
			);
			expect( localizeThemesPath( '/setup/try-theme?theme=issue', 'es', false ) ).toBe(
				'/setup/try-theme?theme=issue'
			);
			expect( localizeThemesPath( '/setup/try-theme?theme=issue', 'en' ) ).toBe(
				'/setup/try-theme?theme=issue'
			);
		} );
	} );
} );
