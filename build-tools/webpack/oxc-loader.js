/**
 * Compiles TypeScript and JSX with Vite's oxc transform and the Vite build's own options.
 * @param {string} source the file's source
 * @param {Object} map    the incoming source map
 */
module.exports = function oxcLoader( source, map ) {
	const callback = this.async();
	const { refresh = false } = this.getOptions();
	Promise.all( [ import( 'vite' ), import( '../vite/base.mjs' ) ] )
		.then( ( [ { transformWithOxc }, { calypsoBase } ] ) =>
			transformWithOxc(
				source,
				this.resourcePath,
				{ sourcemap: this.sourceMap, jsx: { ...calypsoBase().oxc.jsx, refresh } },
				map || undefined
			)
		)
		.then( ( { code, map: outputMap, tsconfigFilePaths = [] } ) => {
			tsconfigFilePaths.forEach( ( file ) => this.addDependency( file ) );
			callback( null, code, outputMap );
		} )
		.catch( callback );
};
