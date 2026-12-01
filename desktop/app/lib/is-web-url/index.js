/**
 * Whether a URL is an absolute `http:` or `https:` URL, the only kind the main process may load
 * into the main view on a page's behalf.
 * @param {string} url
 * @returns {boolean}
 */
module.exports = function isWebURL( url ) {
	try {
		return [ 'http:', 'https:' ].includes( new URL( url ).protocol );
	} catch {
		return false;
	}
};
