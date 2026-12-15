/**
 * PROTOTYPE: the Node server built by Vite in production mode. Spike code, not for merging.
 * Writes `build/server-vite-prod.cjs` and `build/server-vite-prod.externals.json`.
 *
 * Env switches:
 *   SPIKE_OUT          the client build folder under public/ whose manifest gives the image URLs
 *   SPIKE_SERVER_FILE  output file name (default `server-vite-prod.cjs`)
 */
import fs from 'node:fs';
import path from 'node:path';
import { mergeConfig } from 'vite';
import { calypsoBase, root } from './base.mjs';
import { serverOverlay } from './server.mjs';

const outName = process.env.SPIKE_OUT || 'vite';
const fileName = process.env.SPIKE_SERVER_FILE || 'server-vite-prod.cjs';

/**
 * Like webpack's file-loader with `emitFile: false`, but the URL has to be the one the client build
 * emitted, or server-rendered markup would point at images that don't exist. Vite's client manifest
 * lists every imported asset under its source path.
 * @returns {import('vite').Plugin}
 */
function clientFileUrls() {
	const manifestFile = path.join( root, 'public', outName, '.vite/manifest.json' );
	const manifest = JSON.parse( fs.readFileSync( manifestFile, 'utf8' ) );
	const missing = new Set();
	return {
		name: 'calypso-server-client-file-urls',
		enforce: 'pre',
		load( id ) {
			if ( ! /\.(gif|jpe?g|png|svg|webp|woff2?)$/.test( id ) ) {
				return;
			}
			// A symlinked workspace package resolves to its real path under the repo root.
			const key = path.relative( root, fs.realpathSync( id ) );
			const entry = manifest[ key ];
			if ( ! entry ) {
				missing.add( key );
				return `export default ${ JSON.stringify( '/' + key ) };`;
			}
			return `export default ${ JSON.stringify( `/calypso/${ outName }/${ entry.file }` ) };`;
		},
		buildEnd() {
			if ( missing.size ) {
				this.warn(
					`${ missing.size } images the server imports are not in the client manifest: ` +
						[ ...missing ].slice( 0, 20 ).join( ', ' )
				);
			}
		},
	};
}

/**
 * Records every bare import left external, the input for `build/modules.json`.
 * @returns {import('vite').Plugin}
 */
function recordExternals() {
	return {
		name: 'calypso-server-record-externals',
		generateBundle( options, bundle ) {
			const externals = new Set();
			for ( const chunk of Object.values( bundle ) ) {
				if ( chunk.type === 'chunk' ) {
					for ( const id of [ ...chunk.imports, ...chunk.dynamicImports ] ) {
						externals.add( id );
					}
				}
			}
			this.emitFile( {
				type: 'asset',
				fileName: fileName.replace( /\.cjs$/, '.externals.json' ),
				source: JSON.stringify( [ ...externals ].sort(), null, '\t' ),
			} );
		},
	};
}

export function prodServerBuildConfig() {
	// Webpack: `forceAll` outside development, so every isomorphic section is in the bundle.
	const overlay = serverOverlay( { isSectionEnabled: () => true } );
	overlay.plugins = [
		clientFileUrls(),
		...overlay.plugins.filter( ( plugin ) => plugin.name !== 'calypso-server-file-urls' ),
		recordExternals(),
	];
	overlay.cacheDir = path.join( root, '.cache/vite-server-prod' );
	overlay.build.rolldownOptions.output.entryFileNames = fileName;
	overlay.define = {
		...overlay.define,
		// As the webpack server build does.
		'typeof window': JSON.stringify( 'undefined' ),
		'process.env.NODE_ENV': JSON.stringify( 'production' ),
	};
	return mergeConfig( { ...calypsoBase(), mode: 'production' }, overlay );
}

if ( process.argv[ 1 ] === import.meta.filename ) {
	process.env.NODE_ENV = 'production';
	process.env.CALYPSO_ENV ??= 'production';
	const started = performance.now();
	const { build } = await import( 'vite' );
	await build( { ...prodServerBuildConfig(), configFile: false } );
	console.log( `Vite server build: ${ Math.round( performance.now() - started ) }ms` );
}
