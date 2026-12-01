/**
 * Encode single characters with backslashes.
 * @param {string} charStr single-character string.
 * @returns {string} backslash escaped character.
 * @copyright (c) 2013, GoInstant Inc., a salesforce.com company.
 * @license BSD-3-Clause
 * @see https://github.com/goinstant/secure-filters/blob/HEAD/lib/secure-filters.js
 * @private
 */

function jsSlashEncoder( charStr ) {
	const code = charStr.charCodeAt( 0 );
	const hex = code.toString( 16 ).toUpperCase();

	if ( code < 0x80 ) {
		// ASCII
		if ( hex.length === 1 ) {
			return '\\x0' + hex;
		}

		return '\\x' + hex;
	}

	// Unicode
	switch ( hex.length ) {
		case 2:
			return '\\u00' + hex;
		case 3:
			return '\\u0' + hex;
		case 4:
			return '\\u' + hex;
		default:
			// charCodeAt() JS shouldn't return code > 0xFFFF, and only four hex
			// digits can be encoded via `\u`-encoding, so return REPLACEMENT
			// CHARACTER U+FFFD.
			return '\\uFFFD';
	}
}

/**
 * Create JSON serialized string suitable for inclusion in HTML
 * @param {any} value The variable to be serialized
 * @returns {string} JSON serialized string
 */
/**
 * Like `jsonStringifyForHtml`, but stays valid JSON for `application/ld+json`.
 * @param {any} value The JSON-LD document
 * @returns {string} JSON serialized string
 */
exports.jsonLdStringifyForHtml = function ( value ) {
	return JSON.stringify( value ).replace( /</g, '\\u003C' );
};

exports.jsonStringifyForHtml = function ( value ) {
	const jsonInHtmlFilter = /[^\x22,\-.0-9:A-Z[\x5C\]_a-z{}]/g;
	const cdataClose = /\]\](?:>|\\x3E|\\u003E)/gi;
	return (
		JSON.stringify( value )
			.replace( jsonInHtmlFilter, jsSlashEncoder )
			// prevent breaking out of CDATA context.  Escaping < below is sufficient
			// to prevent opening a CDATA context.
			.replace( cdataClose, '\\x5D\\x5D\\x3E' )
	);
};
