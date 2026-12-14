import { vi } from 'vitest';
import {
	getTryThemeUrl,
	interlaceThemes,
	shouldEnableThemesColorScheme,
	shouldSelectSite,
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

	describe( 'shouldSelectSite', () => {
		test( 'asks a logged-in user with more than one site and none selected', () => {
			expect( shouldSelectSite( { isLoggedIn: true, siteCount: 2, siteId: null } ) ).toBe( true );
		} );

		test( 'does not ask a user with one site, unless asked to', () => {
			expect( shouldSelectSite( { isLoggedIn: true, siteCount: 1, siteId: null } ) ).toBe( false );
			expect(
				shouldSelectSite( { isLoggedIn: true, siteCount: 1, siteId: null, askWithOneSite: true } )
			).toBe( true );
		} );

		test( 'does not ask a user with no sites, with a site selected, or logged out', () => {
			const askWithOneSite = true;
			expect( shouldSelectSite( { isLoggedIn: true, siteCount: 0, askWithOneSite } ) ).toBe(
				false
			);
			expect(
				shouldSelectSite( { isLoggedIn: true, siteCount: 2, siteId: 1, askWithOneSite } )
			).toBe( false );
			expect( shouldSelectSite( { isLoggedIn: false, siteCount: 0, askWithOneSite } ) ).toBe(
				false
			);
		} );
	} );

	describe( 'getTryThemeUrl', () => {
		test( 'links to the try-theme flow for the theme', () => {
			expect( getTryThemeUrl( 'twentytwentyfive' ) ).toBe(
				'/setup/try-theme?theme=twentytwentyfive'
			);
		} );

		test( 'carries the style variation picked for it', () => {
			expect( getTryThemeUrl( 'twentytwentyfive', { styleVariationSlug: 'evening' } ) ).toBe(
				'/setup/try-theme?theme=twentytwentyfive&style_variation=evening'
			);
		} );
	} );
} );
