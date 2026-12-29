const fs = require( 'fs' );
const path = require( 'path' );
const webpack = require( 'webpack' );

const DEVELOPMENT = process.env.NODE_ENV === 'development';

module.exports = {
	context: path.join( __dirname, 'app' ),
	output: {
		path: path.join( __dirname, 'dist' ),
		filename: 'index.js',
		libraryTarget: 'commonjs2',
	},
	plugins: [
		new webpack.CopyPlugin( {
			patterns: [
				{
					// CopyPlugin only warns about a missing folder; `realpathSync` fails the build.
					from: fs.realpathSync( path.join( __dirname, 'public_desktop' ) ),
					to: 'public_desktop',
				},
			],
		} ),
	],
	entry: './index.js',
	watch: DEVELOPMENT,
	watchOptions: {
		ignored: /node_modules/,
	},
	target: 'electron-main',
	devtool: 'inline-cheap-source-map',
	node: {
		__filename: true,
		__dirname: false,
	},
	resolve: {
		extensions: [ '.json', '.js', '.mjs', '.jsx', '.ts', '.tsx' ],
		modules: [ 'node_modules' ],
	},
	externals: [ 'ws' ],
	mode: DEVELOPMENT ? 'development' : 'production',
	// This runs from disk, so minifying it only adds the risk of minifier bugs.
	optimization: { minimize: false },
};
