import { validateValueFromSchema } from '@wordpress/abilities';
import { vi } from 'vitest';
import { getGlobalStylesAbility } from '..';
import { waitForMergedGlobalStyles } from '../../../utils/global-styles';
import { getGlobalStylesCallback } from '../callback';

vi.mock( '../../../utils/global-styles', () => ( { waitForMergedGlobalStyles: vi.fn() } ) );

const palette = { default: [ { slug: 'black', color: '#000' } ], theme: [ { slug: 'accent' } ] };
const gradients = { theme: [ { slug: 'dusk' } ] };
const fontFamilies = { theme: [ { slug: 'body', fontFamily: 'Inter' } ] };
const styles = { color: { text: 'var:preset|color|accent' }, elements: { link: {} } };

describe( 'getGlobalStylesCallback', () => {
	beforeEach( () => {
		vi.mocked( waitForMergedGlobalStyles ).mockResolvedValue( {
			settings: {
				color: { palette, gradients, custom: true },
				typography: { fontFamilies, fluid: true },
				layout: { contentSize: '650px' },
				blocks: { 'core/button': { color: { palette } } },
			},
			styles,
		} );
	} );

	it( 'returns the presets to pick from and the styles in effect', async () => {
		const { result } = await getGlobalStylesCallback();

		expect( result ).toEqual( {
			success: true,
			message: 'Read the global styles.',
			details: {
				presets: {
					color: { palette, gradients },
					typography: { fontFamilies },
				},
				styles,
			},
		} );
	} );

	// `big_sky__apply_update_theme` leaves a list of fonts without slugs flat, and nests one keyed
	// by origin a level deeper.
	it.each( [
		[ 'keyed by origin', ( font: object ) => ( { theme: [ font ] } ) ],
		[ 'flat', ( font: object ) => [ font ] ],
		[ 'nested a level deeper', ( font: object ) => ( { theme: { custom: [ font ] } } ) ],
	] )( 'leaves out font files from a list %s', async ( _, toList ) => {
		const font = fontFamilies.theme[ 0 ];
		vi.mocked( waitForMergedGlobalStyles ).mockResolvedValue( {
			settings: {
				typography: {
					fontFamilies: toList( { ...font, fontFace: [ { src: [ 'inter.woff2' ] } ] } ),
				},
			},
			styles,
		} );

		const { result } = await getGlobalStylesCallback();

		expect( result.details?.presets ).toEqual( { typography: { fontFamilies: toList( font ) } } );
	} );

	it( 'fails when the global styles cannot be read', async () => {
		vi.mocked( waitForMergedGlobalStyles ).mockResolvedValue( undefined );

		const { result } = await getGlobalStylesCallback();

		expect( result ).toEqual(
			expect.objectContaining( { success: false, error: expect.stringContaining( 'reload' ) } )
		);
	} );

	it.each( [ true, false ] )( 'returns output its schema accepts, loaded: %s', async ( loaded ) => {
		if ( ! loaded ) {
			vi.mocked( waitForMergedGlobalStyles ).mockResolvedValue( undefined );
		}

		const output = await getGlobalStylesCallback();

		expect(
			validateValueFromSchema( output, getGlobalStylesAbility.output_schema ?? {}, 'output' )
		).toBe( true );
	} );
} );
