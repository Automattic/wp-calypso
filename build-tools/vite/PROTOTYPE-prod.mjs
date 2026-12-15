/**
 * PROTOTYPE: a Vite production build of the browser bundle. Spike code, not for merging.
 *
 * Env switches (all optional):
 *   SPIKE_OUT        output folder under public/ (default `vite`); the base is `/calypso/<SPIKE_OUT>/`
 *   SPIKE_CONDITIONS `none` drops the `development|production` export condition (what dev.mjs does)
 *   SPIKE_INJECT     `false` drops the `process` injection
 *   SPIKE_PARITY     `false` drops the webpack-parity replacements (dashicon, @wordpress/date, moment)
 *   SPIKE_CHUNKING   `default` | `a` | `b` | `c`
 *   SPIKE_EXPERIMENTAL JSON for Rolldown's `experimental`, e.g. `{"lazyBarrel":true}`
 *   SPIKE_INLINE     asset inline limit in bytes (default 0, as webpack's file-loader never inlines)
 *   SPIKE_MINIFY     `false` to skip minification
 *   SPIKE_ENTRIES    comma-separated subset of entries
 *   BUILD_RTL_CSS    `true` runs postcss-rtlcss in combined mode, as dev.mjs does
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import autoprefixer from 'autoprefixer';
// PROTOTYPE: a transitive dependency today; a real config needs it in devDependencies.
// eslint-disable-next-line import/no-extraneous-dependencies
import browserslist from 'browserslist';
import postcssRtlCss from 'postcss-rtlcss';
import { mergeConfig } from 'vite';
import { CALYPSO_SRC, calypsoBase, client, root } from './base.mjs';
import { workspaceDeepImportAliases } from './dev.mjs';

const require = createRequire( import.meta.url );
const sectionsFile = path.join( client, 'sections.js' );
const sectionsMiddlewareFile = path.join( client, 'sections-middleware.js' );

export const outName = process.env.SPIKE_OUT || 'vite';
export const outDir = path.join( root, 'public', outName );
export const base = `/calypso/${ outName }/`;

/** As `entry` in `client/webpack.config.js`, minus `entry-reauth-required`. */
export const prodEntries = {
	'entry-main': 'client/boot/app.js',
	'entry-login': 'client/landing/login/index.js',
	'entry-stepper': 'client/landing/stepper/index.tsx',
	'entry-domains-landing': 'client/landing/domains/index.jsx',
	'entry-browsehappy': 'client/landing/browsehappy/index.jsx',
	'entry-subscriptions': 'client/landing/subscriptions/index.tsx',
	'entry-dashboard-dotcom': 'client/dashboard/app-dotcom/index.ts',
	'entry-dashboard-a4a': 'client/dashboard/app-a4a/index.ts',
};

/** The lowest version of each engine in the `evergreen` browserslist, as Vite's `build.target`. */
export function evergreenTarget() {
	const engines = {
		chrome: 'chrome',
		edge: 'edge',
		firefox: 'firefox',
		safari: 'safari',
		ios_saf: 'ios',
		opera: 'opera',
	};
	const lowest = {};
	for ( const entry of browserslist( null, { env: 'evergreen', path: root } ) ) {
		const [ name, range ] = entry.split( ' ' );
		const engine = engines[ name ];
		const version = parseFloat( range.split( '-' )[ 0 ] );
		if ( engine && ! Number.isNaN( version ) ) {
			lowest[ engine ] = Math.min( lowest[ engine ] ?? Infinity, version );
		}
	}
	return Object.entries( lowest ).map( ( [ engine, version ] ) => `${ engine }${ version }` );
}

const toCodeString = ( value ) =>
	JSON.stringify( value ).replace(
		new RegExp( '[<>' + String.fromCharCode( 0x2028, 0x2029 ) + ']', 'g' ),
		( char ) => '\\u' + char.charCodeAt( 0 ).toString( 16 ).padStart( 4, '0' )
	);

/**
 * The sections transform of dev.mjs with every section forced on (webpack: `forceAll`), plus the
 * two files the server and the translation build need:
 *  - `.vite/calypso-sections.json`: section name -> manifest keys of its modules
 *  - `.vite/calypso-chunks-map.json`: chunk file -> module paths, as webpack's GenerateChunksMapPlugin
 */
function sectionsPlugin() {
	delete require.cache[ sectionsFile ];
	const sections = require( sectionsFile );
	const sectionKeys = {};
	return {
		name: 'calypso-sections-prod',
		enforce: 'pre',
		async buildStart() {
			for ( const section of sections ) {
				const resolved = await this.resolve( section.module, sectionsFile );
				if ( ! resolved ) {
					this.error( `cannot resolve section ${ section.name }: ${ section.module }` );
				}
				// Several sections share a name (e.g. `reader`); webpack merges them into one chunk group.
				const key = path.relative( root, resolved.id.split( '?' )[ 0 ] );
				sectionKeys[ section.name ] ??= [];
				if ( ! sectionKeys[ section.name ].includes( key ) ) {
					sectionKeys[ section.name ].push( key );
				}
			}
		},
		transform( code, id ) {
			// The webpack HMR block `require()`s `./sections`. Rolldown then wraps that ES module and
			// everything it reaches, dynamic imports included, in lazy `__esm` initializers: nearly
			// the whole app. That defeats tree shaking across chunks.
			if ( id === sectionsMiddlewareFile && process.env.SPIKE_KEEP_HMR_REQUIRE !== 'true' ) {
				const replaced = code.replace( "typeof module !== 'undefined' && module.hot", 'false' );
				if ( replaced === code ) {
					this.error( 'the module.hot guard in client/sections-middleware.js has changed' );
				}
				return { code: replaced, map: null };
			}
			if ( id !== sectionsFile ) {
				return;
			}
			const list = sections.map( ( section ) =>
				toCodeString( section ).replace(
					/}$/,
					`, "load": () => import( ${ toCodeString( section.module ) } ) }`
				)
			);
			return { code: `export default [\n${ list.join( ',\n' ) }\n];`, map: null };
		},
		generateBundle( options, bundle ) {
			const chunksMap = {};
			const chunkSizes = {};
			for ( const chunk of Object.values( bundle ) ) {
				if ( chunk.type !== 'chunk' ) {
					continue;
				}
				// Dependencies too: the strings file references `node_modules/@wordpress/...` modules.
				chunksMap[ chunk.fileName ] = Object.keys( chunk.modules )
					.filter( ( id ) => path.isAbsolute( id ) )
					.map( ( id ) => path.relative( root, id.split( '?' )[ 0 ] ) );
				chunkSizes[ chunk.fileName ] = Object.entries( chunk.modules ).map( ( [ id, m ] ) => [
					path.isAbsolute( id ) ? path.relative( root, id ) : id,
					m.renderedLength,
				] );
			}
			this.emitFile( {
				type: 'asset',
				fileName: '.vite/calypso-chunk-sizes.json',
				source: JSON.stringify( chunkSizes ),
			} );
			// Spike diagnostics: every module, and who imports the polyfills and Node builtins.
			const rel = ( id ) => ( path.isAbsolute( id ) ? path.relative( root, id ) : id );
			const allModules = [ ...this.getModuleIds() ];
			const importersOf = {};
			for ( const id of allModules ) {
				if ( /process\/browser\.js$|__vite-browser-external|\0/.test( id ) ) {
					importersOf[ rel( id ) ] = ( this.getModuleInfo( id )?.importers ?? [] ).map( rel );
				}
			}
			this.emitFile( {
				type: 'asset',
				fileName: '.vite/calypso-diagnostics.json',
				source: JSON.stringify( { modules: allModules.map( rel ).sort(), importersOf }, null, 1 ),
			} );
			this.emitFile( {
				type: 'asset',
				fileName: '.vite/calypso-sections.json',
				source: JSON.stringify( sectionKeys, null, '\t' ),
			} );
			this.emitFile( {
				type: 'asset',
				fileName: '.vite/calypso-chunks-map.json',
				source: JSON.stringify( chunksMap ),
			} );
		},
	};
}

/**
 * What `client/webpack.config.js` replaces with plugins and rule-level aliases, which dev.mjs
 * doesn't mirror: dashicon in `@wordpress/components`, `@wordpress/date` in number-formatters.
 */
function webpackParityPlugin() {
	const empty = path.join( client, 'components/empty-component/index.jsx' );
	return {
		name: 'calypso-webpack-parity',
		enforce: 'pre',
		resolveId( source, importer ) {
			if ( ! importer ) {
				return;
			}
			if ( /dashicon/.test( source ) && importer.includes( '@wordpress/components/' ) ) {
				return empty;
			}
			if ( source === '@wordpress/date' && /number-formatters\//.test( importer ) ) {
				return '\0calypso-empty';
			}
		},
		load( id ) {
			if ( id === '\0calypso-empty' ) {
				return 'export default {};';
			}
		},
	};
}

function chunking() {
	const kb = 1024;
	switch ( process.env.SPIKE_CHUNKING ) {
		// A: webpack-like size-bounded vendor/common groups.
		case 'a':
			return {
				groups: [
					{
						name: 'vendor-initial',
						test: /node_modules/,
						tags: [ '$initial' ],
						priority: 3,
						maxSize: 900 * kb,
						entriesAware: true,
					},
					{
						name: 'vendor',
						test: /node_modules/,
						priority: 2,
						minSize: 30 * kb,
						maxSize: 500 * kb,
						minShareCount: 2,
						entriesAware: true,
						entriesAwareMergeThreshold: 60 * kb,
					},
					{
						name: 'common',
						priority: 1,
						minSize: 30 * kb,
						maxSize: 500 * kb,
						minShareCount: 2,
						entriesAware: true,
						entriesAwareMergeThreshold: 60 * kb,
					},
				],
			};
		// B: only merge small shared chunks, by the set of entries that use them.
		case 'b':
			return {
				groups: [
					{
						name: 'shared',
						minShareCount: 2,
						entriesAware: true,
						entriesAwareMergeThreshold: 100 * kb,
						maxSize: 600 * kb,
					},
				],
			};
		// C: inline small common chunks into their consumers.
		case 'c':
			return { experimentalInlineCommonChunks: { maxSize: 20 * kb } };
		default:
			return undefined;
	}
}

/** @returns {import('vite').UserConfig} */
export function prodOverlay() {
	const entryNames = process.env.SPIKE_ENTRIES?.split( ',' ) ?? Object.keys( prodEntries );
	const input = Object.fromEntries(
		entryNames.map( ( name ) => [ name, path.join( root, prodEntries[ name ] ) ] )
	);
	const nodeDebug = JSON.stringify( process.env.NODE_DEBUG || false );
	const target = evergreenTarget();
	const codeSplitting = chunking();
	const conditions =
		process.env.SPIKE_CONDITIONS === 'none'
			? [ CALYPSO_SRC, 'module', 'browser' ]
			: [ CALYPSO_SRC, 'module', 'browser', 'development|production' ];
	return {
		mode: 'production',
		base,
		appType: 'custom',
		publicDir: false,
		cacheDir: path.join( root, '.cache/vite-prod' ),
		plugins: [
			react( { jsxImportSource: '@emotion/react', include: /\.(m?[jt]sx?)$/ } ),
			sectionsPlugin(),
			...( process.env.SPIKE_PARITY === 'false' ? [] : [ webpackParityPlugin() ] ),
		],
		oxc: { include: /\.(m?[jt]sx?)$/, exclude: /node_modules/ },
		define: {
			'typeof window': JSON.stringify( 'object' ),
			'process.env.NODE_DEBUG': nodeDebug,
			'process.env.FORCE_REDUCED_MOTION': JSON.stringify( !! process.env.FORCE_REDUCED_MOTION ),
			'process.env': '{}',
			global: 'window',
		},
		resolve: {
			mainFields: [ 'browser', CALYPSO_SRC, 'module', 'main' ],
			conditions,
			alias: [
				...workspaceDeepImportAliases(),
				{ find: /^store$/, replacement: 'store/dist/store.modern' },
				{
					find: /^calypso\/server\/lib\/logger$/,
					replacement: `${ client }/lib/explat/internals/logger-browser-replacement`,
				},
				{ find: /^path$/, replacement: 'path-browserify' },
				{
					find: /^@automattic\/calypso-color-schemes$/,
					replacement: path.join( root, 'packages/calypso-color-schemes/css/index.css' ),
				},
			],
		},
		css: {
			// Webpack's CSS minifier lets invalid declarations through; Lightning CSS fails on them.
			lightningcss: { errorRecovery: process.env.SPIKE_CSS_STRICT !== 'true' },
			postcss: {
				plugins: [
					autoprefixer(),
					...( process.env.BUILD_RTL_CSS === 'true'
						? [
								postcssRtlCss( {
									ltrPrefix: ':where([dir="ltr"])',
									rtlPrefix: ':where([dir="rtl"])',
								} ),
							]
						: [] ),
				],
			},
			preprocessorOptions: {
				scss: {
					quietDeps: true,
					silenceDeprecations: [ 'import', 'global-builtin', 'color-functions', 'slash-div' ],
				},
			},
		},
		build: {
			outDir,
			emptyOutDir: true,
			manifest: true,
			target,
			sourcemap: false,
			minify: process.env.SPIKE_MINIFY === 'false' ? false : 'oxc',
			assetsInlineLimit: Number( process.env.SPIKE_INLINE ?? 0 ),
			reportCompressedSize: false,
			chunkSizeWarningLimit: 100000,
			rolldownOptions: {
				input,
				...( process.env.SPIKE_EXPERIMENTAL
					? { experimental: JSON.parse( process.env.SPIKE_EXPERIMENTAL ) }
					: {} ),
				...( process.env.SPIKE_INJECT === 'false'
					? {}
					: { transform: { inject: { process: 'process/browser.js' } } } ),
				output: {
					...( codeSplitting ? { codeSplitting } : {} ),
					...( process.env.SPIKE_MINIFY === 'false'
						? {}
						: { minify: { mangle: { reserved: [ '__', '_n', '_nx', '_x' ] } } } ),
				},
			},
		},
	};
}

export function prodConfig() {
	return mergeConfig( calypsoBase(), prodOverlay() );
}

// `node build-tools/vite/PROTOTYPE-prod.mjs` builds.
if ( process.argv[ 1 ] === import.meta.filename ) {
	process.env.NODE_ENV = 'production';
	process.env.BROWSERSLIST_ENV ??= 'evergreen';
	const started = performance.now();
	const { build } = await import( 'vite' );
	await build( { ...prodConfig(), configFile: false } );
	console.log( `Vite client build: ${ Math.round( performance.now() - started ) }ms` );
	console.log( 'target:', evergreenTarget().join( ',' ) );
	fs.writeFileSync(
		path.join( outDir, '.vite/build-ms.txt' ),
		String( Math.round( performance.now() - started ) )
	);
}
