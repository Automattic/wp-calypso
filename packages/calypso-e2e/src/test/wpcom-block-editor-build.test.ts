import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { resolveWpcomBlockEditorFile } from '../wpcom-block-editor-build';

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
