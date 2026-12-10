const path = require( 'path' );
const getBaseWebpackConfig = require( '@automattic/calypso-build/webpack.config.js' );
const DependencyExtractionWebpackPlugin = require( '@wordpress/dependency-extraction-webpack-plugin' );
const ReadableJsAssetsWebpackPlugin = require( '@wordpress/readable-js-assets-webpack-plugin' );
const CopyPlugin = require( 'copy-webpack-plugin' );
const webpack = require( 'webpack' );
const GenerateChunksMapPlugin = require( '../../build-tools/webpack/generate-chunks-map-plugin' );

const isDevelopment = process.env.NODE_ENV !== 'production';

function applyPostCssConfig( rules, config ) {
	return rules.map( ( rule ) => ( {
		...rule,
		use: rule.use?.map( ( loader ) =>
			loader?.loader === require.resolve( 'postcss-loader' )
				? {
						...loader,
						options: {
							...loader.options,
							postcssOptions: {
								...loader.options?.postcssOptions,
								config,
							},
						},
					}
				: loader
		),
	} ) );
}

function getIndividualConfig( options = {} ) {
	const { name, env, argv, injectPolyfill = true } = options;

	const outputPath = path.join( __dirname, 'dist' );
	// Every entry emits into the shared `dist/`, so chunk files (JS and the
	// CSS the base config derives from this name) must be entry-unique —
	// same-named files from another entry's build would overwrite these. The
	// content hash busts CDN caches: chunk URLs carry no `?ver` query, unlike
	// the entries enqueued via `asset.json`.
	const webpackConfig = getBaseWebpackConfig( env, {
		...argv,
		'output-chunk-filename': `${ name }.[name].[contenthash:8].min.js`,
	} );

	return {
		...webpackConfig,
		mode: isDevelopment ? 'development' : 'production',
		entry: { [ name ]: path.join( __dirname, name ) },
		output: {
			...webpackConfig.output,
			path: outputPath,
			filename: '[name].min.js',
			// Entries loaded on the same page (e.g. wp-admin + image-studio)
			// must not share a chunk-loading runtime global.
			chunkLoadingGlobal: `webpackChunk_${ name.replace( /-/g, '_' ) }`,
			uniqueName: name,
			library: 'agentsManager',
		},
		module: {
			...webpackConfig.module,
			rules: [
				...( webpackConfig.module?.rules || [] ),
				// Handle image assets from image-studio package
				{
					test: /\.(webp|png|jpg|jpeg|gif|svg)$/i,
					include: /image-studio/,
					type: 'asset/resource',
					generator: {
						filename: 'images/[name].[contenthash:8][ext]',
					},
				},
				{
					// @wordpress/ui and @wordpress/theme (bundled, via @automattic/charts) opt in to
					// private APIs under names WordPress before 7.0 rejects with a throw. They only
					// unlock each other, so they share a bundled private-apis; the rest use core's.
					test: /node_modules\/@wordpress\/(ui|theme)\/build-module\/lock-unlock\.mjs$/,
					use: path.join( __dirname, 'bundle-private-apis-loader.js' ),
				},
			],
		},
		resolve: {
			...webpackConfig.resolve,
			alias: {
				...( webpackConfig.resolve?.alias || {} ),
				// Share one Smooch instance with the Help Center bundle when both load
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
			new GenerateChunksMapPlugin( {
				output: path.resolve( `./dist/chunks-map-${ name }.json` ),
			} ),
			new DependencyExtractionWebpackPlugin( {
				injectPolyfill,
				outputFilename: '[name].asset.json',
				outputFormat: 'json',
				requestToExternal( request ) {
					// The extraction logic will only extract a package if requestToExternal
					// explicitly returns undefined for the given request. Null
					// shortcuts the logic such that the package will be bundled.
					if ( request === '@wordpress/react-i18n' ) {
						return null;
					}
					// TODO: Remove this override, and the bundled registry in
					// `packages/agents-manager/src/webmcp/registry-ability-provider.ts`, once every
					// site that loads these bundles runs WordPress 7.0 or later.
					// Bundle @wordpress/abilities so bundles work on sites where the
					// package isn't registered as a script — WP_Scripts silently skips
					// scripts with unregistered dependencies.
					if ( request === '@wordpress/abilities' ) {
						return null;
					}
					// Bundled for the same reason: @automattic/charts imports it, and not every
					// site that loads these bundles registers `wp-theme`.
					if ( request === '@wordpress/theme' ) {
						return null;
					}
					// Bundle @wordpress/image-cropper: it is not a wpScript package,
					// so no wp-image-cropper handle exists (Gutenberg bundles it into
					// wp-block-editor), and an external would stop Image Studio loading.
					if ( request === '@wordpress/image-cropper' ) {
						return null;
					}
					// No branch for @wordpress/router or @wordpress/private-apis —
					// core registers both handles and they must stay external. Each
					// keeps module-scope state the editor already owns (the router's
					// history, `unlock()`'s WeakMap); a bundled second copy forks it
					// and silently breaks `editor-navigate`.
				},
			} ),
			new ReadableJsAssetsWebpackPlugin(),
		],
	};
}

/**
 * Reader chat config — bundles all dependencies and emits an asset manifest.
 *
 * DependencyExtractionWebpackPlugin is configured with useDefaults: false so React,
 * WordPress data, and other WP packages remain inlined. The resulting reader-chat.min.js
 * is self-contained and safe to load on the frontend.
 * @param   {Object}  options                       options
 * @param   {Object}  options.env                   environment options
 * @param   {Object}  options.argv                  webpack CLI args
 * @returns {Object}                                webpack config
 */
function getReaderConfig( options = {} ) {
	const { env, argv } = options;
	const outputPath = path.join( __dirname, 'dist' );
	// Chunk files must be entry-unique and content-hashed in the shared
	// `dist/` — see `getIndividualConfig`.
	const webpackConfig = getBaseWebpackConfig( env, {
		...argv,
		'output-chunk-filename': 'reader-chat.[name].[contenthash:8].min.js',
	} );

	return {
		...webpackConfig,
		mode: isDevelopment ? 'development' : 'production',
		entry: { 'reader-chat': path.join( __dirname, 'reader-chat.jsx' ) },
		output: {
			...webpackConfig.output,
			path: outputPath,
			filename: '[name].min.js',
			// Unset the base config's unnamed `window` target: it copies the exports and a permanent `__esModule` onto window.
			libraryTarget: undefined,
			chunkLoadingGlobal: 'webpackChunkJetpackReaderChat',
			uniqueName: 'JetpackReaderChat',
		},
		module: {
			...webpackConfig.module,
			rules: [
				...applyPostCssConfig(
					webpackConfig.module?.rules || [],
					path.join( __dirname, 'reader-chat-postcss.config.js' )
				),
				{
					// P2/O2 expects window._ to remain Underscore.
					resource: require.resolve( 'lodash/lodash.js' ),
					use: path.join( __dirname, 'disable-lodash-amd-loader.js' ),
				},
			],
		},
		resolve: {
			...webpackConfig.resolve,
			alias: {
				...( webpackConfig.resolve?.alias || {} ),
				// Keep libvips' inlined WASM out of the frontend bundle. See
				// reader-chat-vips-stub.js.
				'@wordpress/vips/worker$': path.join( __dirname, 'reader-chat-vips-stub.js' ),
				// Keep the Zendesk client and Smooch out of the frontend bundle. See
				// reader-chat-zendesk-client-stub.js.
				'@automattic/zendesk-client$': path.join( __dirname, 'reader-chat-zendesk-client-stub.js' ),
				'../agent-history': path.join( __dirname, 'reader-chat-route-stub.js' ),
				'../support-guide': path.join( __dirname, 'reader-chat-route-stub.js' ),
				'../zendesk-chat': path.join( __dirname, 'reader-chat-route-stub.js' ),
			},
		},
		optimization: {
			...webpackConfig.optimization,
			// Disable module concatenation so __() calls are not renamed.
			concatenateModules: false,
		},
		plugins: [
			// Strip the base config's DependencyExtractionWebpackPlugin — we want
			// everything bundled, not externalized.
			...webpackConfig.plugins.filter(
				( plugin ) => plugin.constructor.name !== 'DependencyExtractionWebpackPlugin'
			),
			new webpack.DefinePlugin( {
				__i18n_text_domain__: JSON.stringify( 'default' ),
				'process.env.NODE_DEBUG': JSON.stringify( process.env.NODE_DEBUG || false ),
			} ),
			// Paths from the repo root, so the app's own files match their references in the POT.
			new GenerateChunksMapPlugin( {
				output: path.resolve( './dist/chunks-map-reader-chat.json' ),
				base_dir: path.join( __dirname, '../..' ),
			} ),
			new ReadableJsAssetsWebpackPlugin(),
			// Emit the cache-busting manifest without externalizing any dependencies.
			new DependencyExtractionWebpackPlugin( {
				outputFilename: '[name].asset.json',
				outputFormat: 'json',
				useDefaults: false,
			} ),
		],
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

	// Copy the ESM provider wrapper for jetpack-ai-sidebar to dist.
	// This file is pure ESM and doesn't need webpack processing — AM
	// loads it via dynamic import() at runtime.
	const copyEsmProviders = new CopyPlugin( {
		patterns: [
			{
				from: path.join( __dirname, 'jetpack-ai-sidebar.provider.mjs' ),
				to: path.join( __dirname, 'dist', 'jetpack-ai-sidebar.provider.mjs' ),
			},
		],
	} );

	const configs = [
		getIndividualConfig( { env, argv, name: 'agents-manager-gutenberg' } ),
		getIndividualConfig( { env, argv, name: 'agents-manager-wp-admin' } ),
		getIndividualConfig( { env, argv, name: 'image-studio' } ),
		getIndividualConfig( { env, argv, name: 'jetpack-ai-sidebar' } ),
		getIndividualConfig( { env, argv, name: 'agents-manager-gutenberg-disconnected' } ),
		getIndividualConfig( { env, argv, name: 'agents-manager-wooai' } ),
		getReaderConfig( { env, argv } ),
	];

	// Attach the copy plugin to the first config.
	configs[ 0 ].plugins.push( copyEsmProviders );

	return configs;
}

module.exports = getWebpackConfig;
