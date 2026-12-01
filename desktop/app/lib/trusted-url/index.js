const Config = require( '../config' );

/**
 * Tells whether a URL belongs to WordPress.com, or to the Calypso instance the app was pointed at
 * with WP_DESKTOP_BASE_URL. Only these pages get browser permissions and can become the start page.
 * @param {string} url
 * @returns {boolean}
 */
function isTrustedUrl( url ) {
	let parsed;
	try {
		parsed = new URL( url );
	} catch {
		return false;
	}

	try {
		if ( parsed.origin === new URL( Config.baseURL() ).origin ) {
			return true;
		}
	} catch {}

	return (
		parsed.protocol === 'https:' &&
		( parsed.hostname === 'wordpress.com' || parsed.hostname.endsWith( '.wordpress.com' ) )
	);
}

module.exports = { isTrustedUrl };
