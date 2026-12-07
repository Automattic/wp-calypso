import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import {
	readWpcomBlockEditorFilesServed,
	resolveWpcomBlockEditorFile,
} from '../wpcom-block-editor-build';

const BASE = 'https://widgets.wp.com/wpcom-block-editor/';

describe( 'resolveWpcomBlockEditorFile', function () {
	let root: string;
	let distDir: string;

	beforeAll( function () {
		root = fs.mkdtempSync( path.join( os.tmpdir(), 'wpcom-block-editor-' ) );
		distDir = path.join( root, 'dist' );
		fs.mkdirSync( path.join( distDir, 'nested' ), { recursive: true } );
		fs.writeFileSync( path.join( distDir, 'default.editor.min.js' ), '' );
		fs.writeFileSync( path.join( distDir, 'nested', 'common.css' ), '' );
		fs.writeFileSync( path.join( root, 'secret.txt' ), '' );
	} );

	afterAll( function () {
		fs.rmSync( root, { recursive: true, force: true } );
	} );

	test( 'maps a versioned URL to the file without its query string', function () {
		expect( resolveWpcomBlockEditorFile( distDir, `${ BASE }default.editor.min.js?ver=123` ) ).toBe(
			path.join( distDir, 'default.editor.min.js' )
		);
	} );

	test( 'maps a URL in a subdirectory', function () {
		expect( resolveWpcomBlockEditorFile( distDir, `${ BASE }nested/common.css` ) ).toBe(
			path.join( distDir, 'nested', 'common.css' )
		);
	} );

	test.each( [
		[ 'a file the build lacks', `${ BASE }missing.js` ],
		[ 'a directory', `${ BASE }nested/` ],
		[ 'an encoded path out of the build', `${ BASE }..%2Fsecret.txt` ],
		[ 'a malformed escape', `${ BASE }%E0%A4%A.js` ],
	] )( 'returns undefined for %s', function ( _name, url ) {
		expect( resolveWpcomBlockEditorFile( distDir, url ) ).toBeUndefined();
	} );
} );

describe( 'readWpcomBlockEditorFilesServed', function () {
	let recordDir: string;

	beforeAll( function () {
		recordDir = fs.mkdtempSync( path.join( os.tmpdir(), 'wpcom-block-editor-served-' ) );
	} );

	afterAll( function () {
		fs.rmSync( recordDir, { recursive: true, force: true } );
	} );

	// A run that never served a file has no record directory, and must read as zero.
	test( 'returns nothing when no worker recorded a file', function () {
		expect( readWpcomBlockEditorFilesServed( path.join( recordDir, 'missing' ) ) ).toEqual( [] );
	} );

	test( 'merges every worker’s records, each file once', function () {
		fs.writeFileSync(
			path.join( recordDir, 'served-1.log' ),
			'wpcom.editor.min.js\ndefault.editor.min.js\n'
		);
		fs.writeFileSync( path.join( recordDir, 'served-2.log' ), 'default.editor.min.js\n' );

		expect( readWpcomBlockEditorFilesServed( recordDir ) ).toEqual( [
			'default.editor.min.js',
			'wpcom.editor.min.js',
		] );
	} );
} );
