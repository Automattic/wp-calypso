const WebpackRTLPlugin = require( '@automattic/webpack-rtl-plugin' );
const MiniCssExtractPlugin = require( 'mini-css-extract-plugin' );
const MiniCSSRuntimeFullHashPlugin = require( './mini-css-runtime-full-hash' );
const MiniCSSWithRTLPlugin = require( './mini-css-with-rtl' );

const INLINE = /^\?inline$/;

// We do not want css-loader to resolve absolute paths. We typically use `/` to indicate the start
// of the base URL, but starting with css-loader v4, it started trying to handle absolute paths
// itself.
const url = {
	filter: ( path ) => ! path.startsWith( '/' ),
};

const postCssLoader = ( postCssOptions ) => ( {
	loader: require.resolve( 'postcss-loader' ),
	options: {
		postcssOptions: postCssOptions || {},
	},
} );

const sassLoader = ( includePaths ) => ( {
	loader: require.resolve( 'sass-loader' ),
	options: {
		api: 'modern-compiler',
		implementation: require.resolve( 'sass-embedded' ),
		sassOptions: ( loaderContext ) => ( {
			loadPaths: includePaths,
			quietDeps: true,
			...( loaderContext.resourcePath.endsWith( '.css' ) ? { syntax: 'scss' } : {} ),
		} ),
	},
} );

/**
 * Return a webpack loader object containing our styling (Sass -> CSS) stack.
 * @param  {Object}    _                              Options
 * @param  {string[]}  _.includePaths                 Sass files lookup paths
 * @param  {Object}    _.postCssOptions               PostCSS options
 * @returns {Object}                                  webpack loader object
 */
module.exports.loader = ( { includePaths, postCssOptions } ) => ( {
	test: /\.(sc|sa|c)ss$/,
	resourceQuery: { not: [ INLINE ] },
	use: [
		MiniCssExtractPlugin.loader,
		{
			loader: require.resolve( 'css-loader' ),
			options: {
				importLoaders: 2,
				url,
				// Keep css-loader 6's default object with kebab-case keys (`styles[ 'is-current' ]`).
				modules: { auto: true, namedExport: false, exportLocalsConvention: 'as-is' },
			},
		},
		postCssLoader( postCssOptions ),
		sassLoader( includePaths ),
	],
} );

/**
 * Return a webpack loader object that, as in Vite, makes `import css from './style.scss?inline'`
 * give the compiled CSS as a string instead of adding it to the page.
 * @param  {Object}    _                              Options
 * @param  {string[]}  _.includePaths                 Sass files lookup paths
 * @param  {Object}    _.postCssOptions               PostCSS options
 * @returns {Object}                                  webpack loader object
 */
module.exports.inlineLoader = ( { includePaths, postCssOptions } ) => ( {
	test: /\.(sc|sa|c)ss$/,
	resourceQuery: INLINE,
	use: [
		{
			loader: require.resolve( 'css-loader' ),
			options: { importLoaders: 2, url, exportType: 'string' },
		},
		postCssLoader( postCssOptions ),
		sassLoader( includePaths ),
	],
} );

/**
 * Return an array of styling relevant webpack plugin objects.
 * @param  {Object}   _                Options
 * @param  {string}   _.chunkFilename  filename pattern to use for CSS files
 * @param  {string}   _.filename       filename pattern to use for CSS chunk files
 * @param  {boolean}  _.rtl            Whether to generate RTL CSS assets
 * @returns {Object[]}                 styling relevant webpack plugin objects
 */
module.exports.plugins = ( { chunkFilename, filename, rtl = true } ) =>
	[
		new MiniCssExtractPlugin( {
			chunkFilename,
			filename,
			ignoreOrder: true, // suppress conflicting order warnings from mini-css-extract-plugin
			attributes: {
				'data-webpack': true,
			},
			experimentalUseImportModule: true,
		} ),
		new MiniCSSRuntimeFullHashPlugin(),
		rtl && new MiniCSSWithRTLPlugin(),
		rtl && new WebpackRTLPlugin(),
	].filter( Boolean );
