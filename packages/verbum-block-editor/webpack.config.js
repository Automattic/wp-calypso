const { spawnSync } = require( 'child_process' );
const path = require( 'path' );
const getBaseWebpackConfig = require( '@automattic/calypso-build/webpack.config.js' );
const webpack = require( 'webpack' );

/**
 * Consolidated stub that replaces all unused heavy modules.
 */
const stubModule = path.join( __dirname, 'src', 'stubs', 'index.js' );

/**
 * Modules to stub out for bundle size reduction.
 * These are transitive dependencies not needed for the comment editor.
 */
const modulesToStub = [
	// Collaborative editing (~500KB with yjs/lib0/simple-peer)
	/^@wordpress\/sync$/,

	// Date/time functionality (~2.5MB total with date-fns, moment-timezone)
	/^@wordpress\/date$/,
	/^date-fns/,
	/^@date-fns\/tz/,
	/^react-day-picker/,
	/@wordpress\/components\/build-module\/date-time(?:$|\/)/,
	/@wordpress\/components\/build-module\/calendar(?:$|\/)/,
	/@wordpress\/block-editor\/build-module\/components\/date-format-picker(?:$|\/)/,
	/@wordpress\/block-editor\/build-module\/components\/publish-date-time-picker(?:$|\/)/,

	// Command palette (~33KB)
	/^@wordpress\/commands$/,

	// Unused @wordpress/components (~250KB total)
	/@wordpress\/components\/build-module\/navigation(?:$|\/)/,
	/@wordpress\/components\/build-module\/focal-point-picker(?:$|\/)/,
	/@wordpress\/components\/build-module\/color-picker(?:$|\/)/,
	/@wordpress\/components\/build-module\/palette-edit(?:$|\/)/,

	// Client-side image processing (~17MB of inlined WebAssembly); comments can't upload media
	/^@wordpress\/vips\/worker$/,

	// Other unused libraries
	/^marked$/, // Markdown parser (~46KB)
	/^react-easy-crop$/, // Image cropping (~46KB)
];

function getWebpackConfig( env = { source: '' }, argv = {} ) {
	const outputPath = path.join( __dirname, 'dist' );
	const webpackConfig = getBaseWebpackConfig( env, argv );

	return {
		...webpackConfig,
		mode: 'production',
		entry: {
			'block-editor': path.join( __dirname, 'src', 'index.ts' ),
			// The editor links this into its canvas iframe; see `editor-settings.ts`.
			'block-editor-canvas': path.join( __dirname, 'src', 'editor', 'canvas.scss' ),
		},
		output: {
			...webpackConfig.output,
			path: outputPath,
			filename: '[name].min.js',
			library: 'verbumBlockEditor',
		},
		externals: {
			'@wordpress/i18n': [ 'wp', 'i18n' ],
		},
		plugins: [
			...webpackConfig.plugins,
			new webpack.DefinePlugin( {
				'process.env.IS_GUTENBERG_PLUGIN': true,
				// The same value as `cache_buster` in the `build_meta.json` that calypso-apps-builder writes.
				VERBUM_CACHE_BUSTER: JSON.stringify(
					(
						process.env.commit_sha ??
						spawnSync( 'git', [ 'rev-parse', 'HEAD' ], { encoding: 'utf8' } ).stdout.trim()
					).slice( 0, 11 )
				),
			} ),

			// Ignore moment.js locales
			new webpack.IgnorePlugin( {
				resourceRegExp: /^\.\/locale$/,
				contextRegExp: /moment$/,
			} ),

			new webpack.NormalModuleReplacementPlugin(
				/@wordpress\/block-editor\/build-module\/hooks\/auto-inspector-controls\.mjs$/,
				path.join( __dirname, 'src', 'stubs', 'auto-inspector-controls.js' )
			),
			new webpack.NormalModuleReplacementPlugin(
				/@wordpress\/block-editor\/build-module\/components\/(inserter\/menu|list-view\/index|block-bindings\/(source-fields-list|attribute-control)|global-styles\/state-control-badges)\.mjs$|@wordpress\/components\/build-module\/menu\/index\.mjs$/,
				path.join( __dirname, 'src', 'stubs', 'components.js' )
			),

			// Replace all stubbed modules with consolidated stub
			...modulesToStub.map(
				( pattern ) => new webpack.NormalModuleReplacementPlugin( pattern, stubModule )
			),
		],
	};
}

module.exports = getWebpackConfig;
