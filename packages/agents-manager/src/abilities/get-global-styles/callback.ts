import { __ } from '@wordpress/i18n';
import { waitForMergedGlobalStyles, type ThemeJson } from '../../utils/global-styles';
import { isRecord } from '../../utils/is-record';
import { errorResult, successResult } from '../ability-result';
import type { AbilityResult } from '../types';

const PRESET_PATHS = [
	[ 'color', 'palette' ],
	[ 'color', 'gradients' ],
	[ 'color', 'duotone' ],
	[ 'typography', 'fontFamilies' ],
	[ 'typography', 'fontSizes' ],
	[ 'spacing', 'spacingSizes' ],
	[ 'shadow', 'presets' ],
] as const;

// A font's `fontFace` lists its files, which an agent never sets: WordPress.com's default
// fonts alone make it over 100 KB.
function withoutFontFaces( value: unknown ): unknown {
	if ( Array.isArray( value ) ) {
		return value.map( withoutFontFaces );
	}

	if ( ! isRecord( value ) ) {
		return value;
	}

	const { fontFace: _fontFace, ...rest } = value;

	return Object.fromEntries(
		Object.entries( rest ).map( ( [ key, child ] ) => [ key, withoutFontFaces( child ) ] )
	);
}

function getPresets( settings: ThemeJson ): ThemeJson {
	const presets: Record< string, ThemeJson > = {};

	for ( const [ group, name ] of PRESET_PATHS ) {
		const value = isRecord( settings[ group ] ) ? settings[ group ][ name ] : undefined;

		if ( value !== undefined ) {
			presets[ group ] = {
				...presets[ group ],
				[ name ]: name === 'fontFamilies' ? withoutFontFaces( value ) : value,
			};
		}
	}

	return presets;
}

export async function getGlobalStylesCallback(): Promise< AbilityResult > {
	const globalStyles = await waitForMergedGlobalStyles();

	if ( ! globalStyles ) {
		return errorResult( 'The global styles could not be read. Ask the user to reload the editor.' );
	}

	return successResult( __( 'Read the global styles.', __i18n_text_domain__ ), {
		presets: getPresets( globalStyles.settings ),
		styles: globalStyles.styles,
	} );
}
