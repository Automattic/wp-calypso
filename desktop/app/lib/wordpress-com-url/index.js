const Config = require( '../config' );

/**
 * Tells whether a URL is on WordPress.com or one of its subdomains, or on the Calypso instance
 * the app was pointed at with WP_DESKTOP_BASE_URL.
 * @param {string} url
 * @returns {boolean}
 */
function isWordPressComUrl( url ) {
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

module.exports = { isWordPressComUrl };
