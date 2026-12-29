#!/usr/bin/env node

// find all the packages
const fs = require( 'fs' );
const path = require( 'path' );
const {
	default: dsTokenFallbacks,
} = require( '@wordpress/theme-build-tools/postcss-plugins/postcss-ds-token-fallbacks' );
const postcss = require( 'postcss' );
const postcssScss = require( 'postcss-scss' );

const dir = process.cwd();

const inputDir = path.join( dir, 'src' );
const outputDirESM = path.join( dir, 'dist', 'esm' );
const outputDirCJS = path.join( dir, 'dist', 'cjs' );

const ASSET_FILE = /\.(gif|jpe?g|png|webp|svg|scss)$/;

// Like the globs this replaces, skip dot-named entries and `test` folders, and don't follow
// symlinked folders.
function listAssets( relativeDir = '' ) {
	return fs
		.readdirSync( path.join( inputDir, relativeDir ), { withFileTypes: true } )
		.flatMap( ( entry ) => {
			const file = path.join( relativeDir, entry.name );
			if ( entry.name.startsWith( '.' ) ) {
				return [];
			}
			if ( entry.isDirectory() ) {
				return entry.name === 'test' ? [] : listAssets( file );
			}
			return ASSET_FILE.test( entry.name ) ? [ file ] : [];
		} );
}

const assets = listAssets();

function copyAssets( outputDir ) {
	for ( const asset of assets ) {
		const from = path.join( inputDir, asset );
		const to = path.join( outputDir, asset );
		fs.cpSync( from, to, { verbatimSymlinks: true } );
		if ( asset.endsWith( '.scss' ) ) {
			addTokenFallbacks( to );
		}
	}
}

// Consumers compile these files with their own build, which may not add the fallbacks.
function addTokenFallbacks( file ) {
	const source = fs.readFileSync( file, 'utf8' );
	// eslint-disable-next-line @wordpress/no-ds-tokens
	if ( source.includes( '--wpds-' ) ) {
		const options = { from: file, to: file, syntax: postcssScss };
		fs.writeFileSync( file, postcss( [ dsTokenFallbacks ] ).process( source, options ).css );
	}
}

let copyAll = true;
let copyESM = false;
let copyCJS = false;

for ( const arg of process.argv.slice( 2 ) ) {
	if ( arg === '--esm' ) {
		copyAll = false;
		copyESM = true;
	}

	if ( arg === '--cjs' ) {
		copyAll = false;
		copyCJS = true;
	}
}

if ( copyAll || copyESM ) {
	copyAssets( outputDirESM );
}

if ( copyAll || copyCJS ) {
	copyAssets( outputDirCJS );
}
