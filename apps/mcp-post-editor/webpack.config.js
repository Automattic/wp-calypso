const path = require( 'path' );
const getBaseWebpackConfig = require( '@automattic/calypso-build/webpack.config.js' );
const DependencyExtractionWebpackPlugin = require( '@wordpress/dependency-extraction-webpack-plugin' );
const ReadableJsAssetsWebpackPlugin = require( '@wordpress/readable-js-assets-webpack-plugin' );
const webpack = require( 'webpack' );

const isDevelopment = process.env.NODE_ENV !== 'production';

function getWebpackConfig( env = { source: '' }, argv = {} ) {
	env.WP = true;

	const webpackConfig = getBaseWebpackConfig( env, argv );
	let safeHtmlReplaced = 0;

	return {
		...webpackConfig,
		mode: isDevelopment ? 'development' : 'production',
		entry: {
			'mcp-post-editor': path.join( __dirname, 'index.ts' ),
		},
		output: {
			...webpackConfig.output,
			path: path.join( __dirname, 'dist' ),
			filename: '[name].min.js',
			chunkFilename: '[id].[contenthash:8].min.js',
		},
		plugins: [
			...webpackConfig.plugins.filter(
				( plugin ) => plugin.constructor.name !== 'DependencyExtractionWebpackPlugin'
			),
			new DependencyExtractionWebpackPlugin( {
				injectPolyfill: false,
				outputFilename: '[name].asset.json',
				outputFormat: 'json',
				useDefaults: false,
			} ),
			new ReadableJsAssetsWebpackPlugin(),
			new webpack.optimize.LimitChunkCountPlugin( { maxChunks: 1 } ),
			new webpack.IgnorePlugin( { resourceRegExp: /^@wordpress\/vips\/worker$/ } ),
			new webpack.NormalModuleReplacementPlugin( /^\.\/safe-html\.mjs$/, ( resource ) => {
				if ( /@wordpress[\\/]dom[\\/]/.test( resource.context ) ) {
					resource.request = path.join( __dirname, 'editor/sanitize.ts' );
					safeHtmlReplaced++;
				}
			} ),
			{
				apply: ( compiler ) =>
					compiler.hooks.afterCompile.tap( 'SafeHtmlReplaced', ( compilation ) => {
						if ( compilation.compiler.isChild() ) {
							return;
						}
						if ( ! safeHtmlReplaced ) {
							compilation.errors.push(
								new webpack.WebpackError( "@wordpress/dom's safe-html.mjs wasn't replaced" )
							);
						}
					} ),
			},
		],
	};
}

module.exports = getWebpackConfig;
