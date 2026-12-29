const path = require( 'path' );
const {
	default: dsTokenFallbacks,
} = require( '@wordpress/theme-build-tools/postcss-plugins/postcss-ds-token-fallbacks' );
const postcss = require( 'postcss' );

/**
 * Adds the generated fallback to `var( --wpds-* )` references in CSS.
 * It has to run after the consumer's PostCSS plugins: with `preserve: false`,
 * `postcss-custom-properties` replaces every reference that has a fallback with the fallback.
 * @param {string} source The CSS.
 * @param {Object} map    The incoming source map.
 * @param {Object} meta   Metadata from the previous loader, such as its PostCSS AST.
 */
module.exports = function dsTokenFallbacksCssLoader( source, map, meta ) {
	// eslint-disable-next-line @wordpress/no-ds-tokens
	if ( ! source.includes( '--wpds-' ) ) {
		this.callback( null, source, map, meta );
		return;
	}

	const result = postcss( [ dsTokenFallbacks ] ).process( source, {
		from: this.resourcePath,
		to: this.resourcePath,
		map: this.sourceMap ? { prev: map, inline: false, annotation: false } : false,
	} );
	const css = result.css;
	const outputMap = result.map?.toJSON();
	if ( outputMap ) {
		// PostCSS makes the sources relative to the file, but `css-loader` expects absolute paths.
		outputMap.sources = outputMap.sources.map( ( file ) =>
			/^[a-z][a-z\d+.-]+:/i.test( file ) ? file : path.resolve( this.context, file )
		);
	}
	this.callback( null, css, outputMap );
};
