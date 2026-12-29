/**
 * WARNING: No ES6 modules here. Not transpiled!
 */
const { existsSync } = require( 'fs' );
const path = require( 'path' );
const getBaseWebpackConfig = require( '@automattic/calypso-build/webpack.config.js' );
const ReadableJsAssetsWebpackPlugin = require( '@wordpress/readable-js-assets-webpack-plugin' );
const webpack = require( 'webpack' );
const GenerateChunksMapPlugin = require( '../../build-tools/webpack/generate-chunks-map-plugin' );

function ifExists( rule ) {
	return existsSync( rule.from ) ? rule : undefined;
}

function getWebpackConfig( env = { block: '' }, argv ) {
	const webpackConfig = getBaseWebpackConfig( { ...env, WP: true }, argv );
	const isProduction = process.env.NODE_ENV === 'production';

	const blockName = env.block.split( '/' ).pop();
	const blockPath = path.join( __dirname, 'block-library/', blockName );

	if ( ! blockName ) {
		throw new Error( 'No block specified.' );
	}

	const entry = () => {
		if ( existsSync( path.join( blockPath, 'view-odie.js' ) ) ) {
			return {
				index: path.join( blockPath, 'index' ),
				view: path.join( blockPath, 'view' ),
				'view-odie': path.join( blockPath, 'view-odie' ),
			};
		}
		return {
			index: path.join( blockPath, 'index' ),
			view: path.join( blockPath, 'view' ),
		};
	};

	return {
		...webpackConfig,
		entry,
		output: {
			...webpackConfig.output,
			path: path.join( blockPath, '/build/' ),
			filename: '[name].js',
		},
		plugins: [
			...webpackConfig.plugins,
			new ReadableJsAssetsWebpackPlugin(),
			new webpack.CopyPlugin( {
				patterns: [
					ifExists( {
						from: path.resolve( blockPath, 'assets' ),
						to: 'assets',
					} ),
					ifExists( {
						from: path.resolve( blockPath, 'index.php' ),
						transform( content ) {
							return content
								.toString()
								.replaceAll( '/build/rtl', '/rtl' )
								.replaceAll( '/build', '' );
						},
					} ),
					ifExists( {
						from: path.resolve( blockPath, 'includes.php' ),
						transform( content ) {
							return content
								.toString()
								.replaceAll( '/build/rtl', '/rtl' )
								.replaceAll( '/build', '' );
						},
					} ),
					ifExists( {
						from: path.resolve( blockPath, 'block.json' ),
					} ),
					ifExists( {
						from: path.resolve( blockPath, 'rtl/block.json' ),
						to: 'rtl',
					} ),
				].filter( Boolean ),
			} ),
			new webpack.DefinePlugin( {
				__i18n_text_domain__: JSON.stringify( 'happy-blocks' ),
			} ),
			...( isProduction
				? [
						new GenerateChunksMapPlugin( {
							output: path.join( blockPath, 'build/chunks-map.json' ),
						} ),
					]
				: [] ),
		],
	};
}

module.exports = getWebpackConfig;
