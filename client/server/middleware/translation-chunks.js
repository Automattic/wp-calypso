const { readFile } = require( 'fs/promises' );
const path = require( 'path' );
const Lru = require( 'lru' );

// Written by bin/build-languages.js: `{ locales, chunks }`, where `chunks` maps each chunk ID
// to the IDs of the strings its modules use.
const INDEX_FILENAME = 'translation-chunks-index.json';

// Prototype-related keys a translated string must never introduce as data:
// assigning `__proto__` would mutate the prototype rather than add a key, so all
// three are skipped defensively.
const PICK_BLOCKED_KEYS = new Set( [ '__proto__', 'constructor', 'prototype' ] );

// Selects the given keys from `object` that are present, excluding the
// prototype-related keys above.
function pick( object, keys ) {
	const result = {};
	for ( const key of keys ) {
		if ( ! PICK_BLOCKED_KEYS.has( key ) && Object.hasOwn( object, key ) ) {
			result[ key ] = object[ key ];
		}
	}
	return result;
}

/**
 * Serves `<locale>-<chunk>.json` and `<locale>-<chunk>.js` translation chunks, built on request
 * from the full locale file and the chunk index rather than written out for every locale and
 * chunk at build time. A chunk with no translated strings falls through, as a missing file would.
 * @param {string} languagesDir The directory holding the locale files and the chunk index.
 * @returns {import('express').RequestHandler}
 */
function translationChunks( languagesDir ) {
	let indexPromise = null;
	// A parsed locale takes up to 7.5 MB of heap (about 100 MB for 16 large ones), and a miss
	// blocks for about 20 ms to parse it. 16 matches the locales `magnificent_non_en_locales` lists.
	const localeCache = new Lru( { max: 16 } );

	function cached( load, clear ) {
		const promise = load();
		promise.catch( clear );
		return promise;
	}

	function getIndex() {
		indexPromise ??= cached(
			async () => JSON.parse( await readFile( path.join( languagesDir, INDEX_FILENAME ), 'utf8' ) ),
			() => ( indexPromise = null )
		);
		return indexPromise;
	}

	function getLocale( locale ) {
		let promise = localeCache.get( locale );
		if ( ! promise ) {
			promise = cached(
				async () =>
					JSON.parse(
						await readFile( path.join( languagesDir, `${ locale }-v1.1.json` ), 'utf8' )
					),
				() => localeCache.remove( locale )
			);
			localeCache.set( locale, promise );
		}
		return promise;
	}

	return async ( req, res, next ) => {
		const match = req.path.match( /^\/([^/]+)\.(js|json)$/ );
		if ( ! match ) {
			return next();
		}
		const [ , name, fileType ] = match;

		let index;
		let localeData;
		let locale;
		try {
			index = await getIndex();
			locale = index.locales.find(
				( slug ) =>
					name.startsWith( `${ slug }-` ) &&
					Object.hasOwn( index.chunks, name.slice( slug.length + 1 ) )
			);
			localeData = locale && ( await getLocale( locale ) );
		} catch {
			// No index or locale file, e.g. a build without translation chunks.
		}
		if ( ! localeData ) {
			return next();
		}

		const chunkId = name.slice( locale.length + 1 );
		const translations = pick( localeData, index.chunks[ chunkId ] );
		if ( Object.keys( translations ).length === 0 ) {
			return next();
		}

		const json = JSON.stringify( translations );
		res.set( 'Cache-Control', 'public, max-age=0' );
		res
			.type( fileType )
			.send(
				fileType === 'js'
					? `var i18nTranslationChunks = i18nTranslationChunks || {}; i18nTranslationChunks[${ JSON.stringify(
							chunkId
						) }] = ${ json }`
					: json
			);
	};
}

module.exports = { translationChunks, pick, INDEX_FILENAME };
