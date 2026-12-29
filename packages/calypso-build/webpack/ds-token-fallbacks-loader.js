const {
	default: dsTokenFallbacks,
} = require( '@wordpress/theme-build-tools/vite-plugins/vite-ds-token-fallbacks' );

// `@wordpress/theme-build-tools` has no webpack loader. Its Vite plugin's transform needs no Vite.
const { transform } = dsTokenFallbacks();

/**
 * Adds the generated fallback to `var( --wpds-* )` references in JavaScript and TypeScript source.
 * It parses the source as written, so it has to run before the loader that compiles it.
 * @param {string} source The file's source.
 * @param {Object} map    The incoming source map.
 */
module.exports = function dsTokenFallbacksLoader( source, map ) {
	const result = transform( source, this.resourcePath );
	if ( result ) {
		this.callback( null, result.code, result.map );
	} else {
		this.callback( null, source, map );
	}
};
