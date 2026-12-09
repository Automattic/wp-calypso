/**
 * @vitest-environment node
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import express from 'express';
import nock from 'nock';
import { translationChunks } from '../translation-chunks';

describe( 'translation chunks middleware', () => {
	let server;
	let base;

	beforeAll( () => {
		nock.enableNetConnect( 'localhost' );
		const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'translation-chunks-' ) );
		fs.writeFileSync(
			path.join( dir, 'translation-chunks-index.json' ),
			JSON.stringify( {
				locales: [ 'pt', 'pt-br' ],
				chunks: { 'main.min': [ 'Hello', 'Untranslated' ], 'empty.min': [ 'Untranslated' ] },
			} )
		);
		fs.writeFileSync(
			path.join( dir, 'pt-br-v1.1.json' ),
			JSON.stringify( { '': { localeSlug: 'pt-br' }, Hello: [ 'Olá' ], Bye: [ 'Tchau' ] } )
		);

		const app = express();
		app.use( '/languages', translationChunks( dir ) );
		app.use( ( req, res ) => res.sendStatus( 404 ) );
		server = app.listen( 0 );
		base = `http://localhost:${ server.address().port }/languages`;
	} );

	afterAll( () => {
		server.close();
		nock.disableNetConnect();
	} );

	it( 'serves the JSON and script forms of a chunk with only its translated strings', async () => {
		const json = await fetch( `${ base }/pt-br-main.min.json` );
		expect( await json.text() ).toBe( '{"Hello":["Olá"]}' );

		const js = await fetch( `${ base }/pt-br-main.min.js` );
		expect( js.headers.get( 'content-type' ) ).toMatch( /javascript/ );
		expect( await js.text() ).toBe(
			'var i18nTranslationChunks = i18nTranslationChunks || {}; i18nTranslationChunks["main.min"] = {"Hello":["Olá"]}'
		);
	} );

	it( 'falls through for a chunk with no translated strings, as for a missing file', async () => {
		expect( ( await fetch( `${ base }/pt-br-empty.min.json` ) ).status ).toBe( 404 );
	} );
} );
