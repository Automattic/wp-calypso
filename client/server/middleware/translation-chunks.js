import { readFile } from 'fs/promises';
import path from 'path';
import { getLanguageSlugs } from '@automattic/i18n-utils';

// Longest first, so `pt-br-<chunk>` is read as locale `pt-br`, not `pt`.
const LOCALE_SLUGS = getLanguageSlugs().sort( ( a, b ) => b.length - a.length );

/**
 * Serves `<locale>-<chunk>.js`, the script form of a translation chunk the page loads with a
 * `<script>` tag, from the `<locale>-<chunk>.json` file the build writes. Mount it after the
 * static file server, so it only answers for files that don't exist.
 * @param {string} languagesDir The directory holding the translation chunk files.
 * @returns {import('express').RequestHandler}
 */
export function translationChunkScripts( languagesDir ) {
	return async ( req, res, next ) => {
		const name = req.path.match( /^\/([^/]+)\.js$/ )?.[ 1 ];
		const locale = name && LOCALE_SLUGS.find( ( slug ) => name.startsWith( `${ slug }-` ) );
		// `<locale>-v1.1.json` is the full locale file, not a chunk.
		if ( ! locale || name.endsWith( '-v1.1' ) ) {
			return next();
		}

		let json;
		try {
			json = await readFile( path.join( languagesDir, `${ name }.json` ), 'utf8' );
		} catch {
			return next();
		}

		const chunkId = name.slice( locale.length + 1 );
		res.set( {
			'Cache-Control': 'public, max-age=0',
			'Content-Type': 'application/javascript; charset=utf-8',
		} );
		res.send(
			`var i18nTranslationChunks = i18nTranslationChunks || {}; i18nTranslationChunks[${ JSON.stringify(
				chunkId
			) }] = ${ json }`
		);
	};
}
