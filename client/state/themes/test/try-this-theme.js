import { vi } from 'vitest';
import { recordTryThemeClick } from 'calypso/state/themes/actions/record-try-theme-click';
import { isThemeTryable } from 'calypso/state/themes/selectors/is-theme-tryable';

vi.mock( 'calypso/state/analytics/actions', () => ( {
	recordTracksEvent: ( name, properties ) => ( {
		type: 'ANALYTICS_EVENT_RECORD',
		name,
		properties,
	} ),
} ) );

describe( 'Try this theme', () => {
	describe( 'recordTryThemeClick()', () => {
		const run = (
			themeId,
			source,
			themePreviewOptions = {},
			currentUser = { id: null },
			queries = {}
		) => {
			const dispatch = vi.fn();
			const getState = () => ( { themes: { themePreviewOptions, queries }, currentUser } );
			recordTryThemeClick( themeId, undefined, source )( dispatch, getState );
			return dispatch.mock.calls.map( ( [ action ] ) => action );
		};

		test( 'records the theme and where it was clicked', () => {
			expect( run( 'twentytwentyfive', 'showcase-sheet' ) ).toEqual( [
				{
					type: 'ANALYTICS_EVENT_RECORD',
					name: 'calypso_theme_try_click',
					properties: {
						theme: 'twentytwentyfive',
						style_variation: undefined,
						source: 'sheet',
						tier: undefined,
						arm: 'treatment',
						is_logged_in: false,
						has_sites: false,
					},
				},
			] );
		} );

		test( 'records the theme tier, and the demo preview as a source', () => {
			const wpcom = { getItem: () => ( { id: 'assembler', theme_tier: { slug: 'personal' } } ) };
			const [ tracks ] = run( 'assembler', 'preview', {}, { id: null }, { wpcom } );

			expect( tracks.properties ).toMatchObject( { source: 'preview', tier: 'personal' } );
		} );

		test( 'records whether a logged-in user has sites', () => {
			const [ tracks ] = run(
				'twentytwentyfive',
				'showcase',
				{},
				{ id: 1, user: { ID: 1, site_count: 2 } }
			);

			expect( tracks.properties ).toMatchObject( { is_logged_in: true, has_sites: true } );
		} );

		test( 'records the style variation picked for the theme', () => {
			const [ tracks ] = run( 'twentytwentyfive', 'showcase', {
				themeId: 'twentytwentyfive',
				styleVariation: { slug: 'evening', title: 'Evening' },
			} );

			expect( tracks.properties.style_variation ).toBe( 'evening' );
		} );

		test( 'ignores a style variation picked for another theme', () => {
			const [ tracks ] = run( 'twentytwentyfive', 'showcase', {
				themeId: 'assembler',
				styleVariation: { slug: 'evening' },
			} );

			expect( tracks.properties.style_variation ).toBeUndefined();
		} );
	} );

	describe( 'isThemeTryable()', () => {
		const stateWith = ( theme ) => ( {
			themes: {
				queries: {
					wpcom: {
						getItem: ( id ) => ( id === theme?.id ? theme : null ),
					},
					wporg: { getItem: () => null },
				},
			},
		} );

		test( 'is true for a free or premium theme WordPress.com manages', () => {
			expect(
				isThemeTryable(
					stateWith( { id: 'twentytwentyfive', theme_tier: { slug: 'free' } } ),
					'twentytwentyfive'
				)
			).toBe( true );
			expect(
				isThemeTryable( stateWith( { id: 'lather', theme_tier: { slug: 'premium' } } ), 'lather' )
			).toBe( true );
		} );

		test( 'is false for a partner theme, a community theme, or one not on WordPress.com', () => {
			expect(
				isThemeTryable(
					stateWith( {
						id: 'tsubaki',
						theme_type: 'managed-external',
						theme_tier: { slug: 'partner' },
					} ),
					'tsubaki'
				)
			).toBe( false );
			expect(
				isThemeTryable( stateWith( { id: 'astra', theme_tier: { slug: 'community' } } ), 'astra' )
			).toBe( false );
			expect( isThemeTryable( stateWith( null ), 'astra' ) ).toBe( false );
		} );

		test( 'is false for a retired theme', () => {
			expect(
				isThemeTryable(
					stateWith( { id: 'old', theme_tier: { slug: 'free' }, retired: true } ),
					'old'
				)
			).toBe( false );
		} );
	} );
} );
