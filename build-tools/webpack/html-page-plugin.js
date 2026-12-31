const { Compilation, sources } = require( 'webpack' );

const PLUGIN_NAME = 'HtmlPagePlugin';

/**
 * Emits an HTML page that loads the build's entry files.
 */
class HtmlPagePlugin {
	/**
	 * @param {Object}   options
	 * @param {string}   options.filename   page file name, relative to the output path
	 * @param {string}   options.publicPath URL the entry files are served from
	 * @param {boolean}  [options.rtl]      whether to load the RTL stylesheets instead of the LTR ones
	 * @param {Function} options.template   returns the page's HTML, given its `styles` and `scripts` tags
	 */
	constructor( { filename, publicPath, rtl = false, template } ) {
		this.options = { filename, publicPath, rtl, template };
	}

	apply( compiler ) {
		const { filename, publicPath, rtl, template } = this.options;

		compiler.hooks.thisCompilation.tap( PLUGIN_NAME, ( compilation ) => {
			compilation.hooks.processAssets.tap(
				{ name: PLUGIN_NAME, stage: Compilation.PROCESS_ASSETS_STAGE_OPTIMIZE_INLINE },
				() => {
					const files = new Set(
						[ ...compilation.entrypoints.values() ].flatMap( ( entry ) => entry.getFiles() )
					);
					const url = ( file ) => `${ publicPath }${ file }?${ compilation.hash }`;

					const styles = [ ...files ]
						.filter( ( file ) => file.endsWith( '.css' ) && file.endsWith( '.rtl.css' ) === rtl )
						.map( ( file ) => `<link href="${ url( file ) }" rel="stylesheet">` )
						.join( '' );
					const scripts = [ ...files ]
						.filter( ( file ) => file.endsWith( '.js' ) )
						.map( ( file ) => `<script src="${ url( file ) }"></script>` )
						.join( '' );

					const html = template( { styles, scripts } ).replace( /\n\s*/g, '' );
					compilation.emitAsset( filename, new sources.RawSource( html ) );
				}
			);
		} );
	}
}

module.exports = HtmlPagePlugin;
