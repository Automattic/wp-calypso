import { vi } from 'vitest';
import { THEME_TRY_CLOSE, THEME_TRY_OPEN } from 'calypso/state/themes/action-types';
import { closeTryTheme, openTryTheme } from 'calypso/state/themes/actions/try-theme';
import { themeTry } from 'calypso/state/themes/reducer';
import { getTryTheme } from 'calypso/state/themes/selectors/get-try-theme';

vi.mock( 'calypso/state/analytics/actions', () => ( {
	recordTracksEvent: ( name, properties ) => ( {
		type: 'ANALYTICS_EVENT_RECORD',
		name,
		properties,
	} ),
} ) );

describe( 'Try this theme', () => {
	describe( 'openTryTheme()', () => {
		const run = ( themeId, source, themePreviewOptions = {}, currentUser = { id: null } ) => {
			const dispatch = vi.fn();
			const getState = () => ( { themes: { themePreviewOptions }, currentUser } );
			openTryTheme( themeId, undefined, source )( dispatch, getState );
			return dispatch.mock.calls.map( ( [ action ] ) => action );
		};

		test( 'records the click and opens with the theme and where it was asked from', () => {
			const [ tracks, open ] = run( 'twentytwentyfive', 'showcase-sheet' );

			expect( tracks ).toEqual( {
				type: 'ANALYTICS_EVENT_RECORD',
				name: 'calypso_themes_try_this_theme_click',
				properties: {
					theme: 'twentytwentyfive',
					style_variation: undefined,
					source: 'showcase-sheet',
					is_logged_in: false,
					has_sites: false,
				},
			} );
			expect( open ).toEqual( {
				type: THEME_TRY_OPEN,
				themeId: 'twentytwentyfive',
				styleVariation: undefined,
				source: 'showcase-sheet',
			} );
		} );

		test( 'records whether a logged-in user has sites', () => {
			const [ tracks ] = run(
				'twentytwentyfive',
				'showcase',
				{},
				{
					id: 1,
					user: { ID: 1, site_count: 2 },
				}
			);

			expect( tracks.properties ).toMatchObject( { is_logged_in: true, has_sites: true } );
		} );

		test( 'takes the style variation picked for the theme', () => {
			const [ , open ] = run( 'twentytwentyfive', 'showcase', {
				themeId: 'twentytwentyfive',
				styleVariation: { slug: 'evening', title: 'Evening' },
			} );

			expect( open.styleVariation ).toBe( 'evening' );
		} );

		test( 'ignores a style variation picked for another theme', () => {
			const [ , open ] = run( 'twentytwentyfive', 'showcase', {
				themeId: 'assembler',
				styleVariation: { slug: 'evening' },
			} );

			expect( open.styleVariation ).toBeUndefined();
		} );
	} );

	describe( 'themeTry reducer', () => {
		test( 'is null by default', () => {
			expect( themeTry( undefined, {} ) ).toBeNull();
		} );

		test( 'holds the theme asked for', () => {
			expect(
				themeTry( null, {
					type: THEME_TRY_OPEN,
					themeId: 'twentytwentyfive',
					styleVariation: 'evening',
					source: 'showcase',
				} )
			).toEqual( { themeId: 'twentytwentyfive', styleVariation: 'evening', source: 'showcase' } );
		} );

		test( 'clears on close', () => {
			expect( themeTry( { themeId: 'twentytwentyfive' }, closeTryTheme() ) ).toBeNull();
			expect( closeTryTheme() ).toEqual( { type: THEME_TRY_CLOSE } );
		} );
	} );

	describe( 'getTryTheme()', () => {
		test( 'returns the request, or null', () => {
			expect( getTryTheme( { themes: { themeTry: { themeId: 'twentytwentyfive' } } } ) ).toEqual( {
				themeId: 'twentytwentyfive',
			} );
			expect( getTryTheme( { themes: {} } ) ).toBeNull();
		} );
	} );
} );
