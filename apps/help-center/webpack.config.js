const path = require( 'path' );
const getBaseWebpackConfig = require( '@automattic/calypso-build/webpack.config.js' );
const DependencyExtractionWebpackPlugin = require( '@wordpress/dependency-extraction-webpack-plugin' );
const ReadableJsAssetsWebpackPlugin = require( '@wordpress/readable-js-assets-webpack-plugin' );
const CopyPlugin = require( 'copy-webpack-plugin' );
const HtmlWebpackPlugin = require( 'html-webpack-plugin' );
const webpack = require( 'webpack' );
const GenerateChunksMapPlugin = require( '../../build-tools/webpack/generate-chunks-map-plugin' );

const isDevelopment = process.env.NODE_ENV !== 'production';

function getIndividualConfig( options = {} ) {
	// A standalone entry gets a page of its own and bundles what WordPress otherwise provides.
	const { name, env, argv, injectPolyfill = true, standalone = false } = options;

	const outputPath = path.join( __dirname, 'dist' );
	// Chunk URLs carry no `?ver` query, unlike the entries, so chunk files need a content hash to
	// bust CDN and browser caches. Passing the name to the base config gives the CSS chunks it
	// derives from it the hash too. Every entry also emits into the shared `dist/`, and the hash
	// keeps one entry's chunks from overwriting another's.
	const webpackConfig = getBaseWebpackConfig( standalone ? { ...env, WP: false } : env, {
		...argv,
		'output-chunk-filename': '[id].[contenthash:8].min.js',
	} );

	return {
		...webpackConfig,
		mode: isDevelopment ? 'development' : 'production',
		entry: { [ name ]: path.join( __dirname, name ) },
		output: {
			...webpackConfig.output,
			path: outputPath,
			filename: '[name].min.js', // dynamic filename
			library: 'helpCenter',
		},
		resolve: {
			...webpackConfig.resolve,
			alias: {
				...( webpackConfig.resolve?.alias || {} ),
				// Share one Smooch instance with the Agents Manager bundle when both load
				// together (e.g. the Site Editor). See smooch-shim.js.
				smooch$: path.join( __dirname, '../../build-tools/webpack/smooch-shim.js' ),
			},
		},
		optimization: {
			...webpackConfig.optimization,
			// disable module concatenation so that instances of `__()` are not renamed
			concatenateModules: false,
		},
		plugins: [
			...webpackConfig.plugins.filter(
				( plugin ) => plugin.constructor.name !== 'DependencyExtractionWebpackPlugin'
			),
			new webpack.DefinePlugin( {
				__i18n_text_domain__: JSON.stringify( 'default' ),
				'process.env.NODE_DEBUG': JSON.stringify( process.env.NODE_DEBUG || false ),
			} ),
			// Paths from the repo root, so the app's own files match their references in the POT.
			new GenerateChunksMapPlugin( {
				output: path.resolve( `./dist/chunks-map-${ name }.json` ),
				base_dir: path.join( __dirname, '../..' ),
			} ),
			! standalone &&
				new DependencyExtractionWebpackPlugin( {
					injectPolyfill,
					outputFilename: '[name].asset.json',
					outputFormat: 'json',
					requestToExternal( request ) {
						// The extraction logic will only extract a package if requestToExternal
						// explicitly returns undefined for the given request. Null
						// shortcuts the logic such that the package will be bundled instead.
						if ( request === '@wordpress/react-i18n' ) {
							return null;
						}
					},
				} ),
			standalone &&
				new HtmlWebpackPlugin( {
					filename: path.join( outputPath, 'index.html' ),
					template: path.join( __dirname, `${ name }.ejs` ),
					// WordPress.com serves the page from its own host; the assets stay on this one.
					publicPath: 'https://widgets.wp.com/help-center/',
					hash: true,
					inject: false,
					scriptLoading: 'blocking',
				} ),
			new ReadableJsAssetsWebpackPlugin(),
			new CopyPlugin( {
				patterns: [
					{
						from: path.join( __dirname, 'help-icon.svg' ),
						to: path.join( __dirname, 'dist' ),
					},
				],
			} ),
		].filter( Boolean ),
	};
}

/* Arguments to this function replicate webpack's so this config can be used on the command line,
 * with individual options overridden by command line args.
 * @see {@link https://webpack.js.org/configuration/configuration-types/#exporting-a-function}
 * @see {@link https://webpack.js.org/api/cli/}
 * @param   {Object}  env                           environment options
 * @param   {string}  env.source                    plugin slugs, comma separated list
 * @param   {Object}  argv                          options map
 * @param   {string}  argv.entry                    entry path
 * @returns {Object}                                webpack config
 */
function getWebpackConfig( env = { source: '' }, argv = {} ) {
	env.WP = true;

	return [
		getIndividualConfig( { env, argv, name: 'help-center-gutenberg' } ),
		getIndividualConfig( { env, argv, name: 'help-center-wp-admin' } ),
		getIndividualConfig( { env, argv, name: 'help-center-customizer' } ),
		getIndividualConfig( { env, argv, name: 'help-center-gutenberg-disconnected' } ),
		getIndividualConfig( { env, argv, name: 'help-center-logged-out' } ),
		getIndividualConfig( { env, argv, name: 'help-center-gutenberg-embed' } ),
		getIndividualConfig( { env, argv, name: 'help-center-app', standalone: true } ),
		getIndividualConfig( {
			env,
			argv,
			injectPolyfill: false,
			name: 'help-center-wp-admin-embed',
		} ),
		getIndividualConfig( {
			env,
			argv,
			injectPolyfill: false,
			name: 'help-center-wp-admin-disconnected',
		} ),
	];
}

module.exports = getWebpackConfig;
