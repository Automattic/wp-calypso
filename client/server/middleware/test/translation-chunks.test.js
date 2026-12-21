/**
 * @vitest-environment node
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import express from 'express';
import nock from 'nock';
import { translationChunkScripts } from '../translation-chunks';

describe( 'translation chunk scripts middleware', () => {
	let server;
	let base;

	beforeAll( () => {
		nock.enableNetConnect( 'localhost' );
		const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'translation-chunks-' ) );
		fs.writeFileSync( path.join( dir, 'pt-br-main.min.json' ), '{"Hello":["Olá"]}' );
		fs.writeFileSync( path.join( dir, 'pt-br-v1.1.json' ), '{}' );

		const app = express();
		app.use( '/languages', translationChunkScripts( dir ) );
		app.use( ( req, res ) => res.sendStatus( 404 ) );
		server = app.listen( 0 );
		base = `http://localhost:${ server.address().port }/languages`;
	} );

	afterAll( () => {
		server.close();
		nock.disableNetConnect();
	} );

	it( 'serves a chunk script from its JSON file, keyed by the chunk ID', async () => {
		const response = await fetch( `${ base }/pt-br-main.min.js` );
		expect( response.headers.get( 'content-type' ) ).toMatch( /javascript/ );
		expect( await response.text() ).toBe(
			'var i18nTranslationChunks = i18nTranslationChunks || {}; i18nTranslationChunks["main.min"] = {"Hello":["Olá"]}'
		);
	} );

	it( 'falls through when the chunk has no JSON file, or the file is the full locale', async () => {
		expect( ( await fetch( `${ base }/pt-br-missing.min.js` ) ).status ).toBe( 404 );
		expect( ( await fetch( `${ base }/pt-br-v1.1.js` ) ).status ).toBe( 404 );
	} );
} );
