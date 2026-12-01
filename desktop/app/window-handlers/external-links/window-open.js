const isWebURL = require( '../../lib/is-web-url' );

function isGoogleLoginPopup( url ) {
	try {
		const { origin, pathname } = new URL( url );
		return origin === 'https://accounts.google.com' && /^\/o\/oauth2\/auth(\/|$)/.test( pathname );
	} catch {
		return false;
	}
}

/**
 * Decides what to do with a request to open a new window (target="_blank" links, window.open()).
 * @param {string} url The URL the new window was requested for.
 * @param {string} targetURL The URL of the link last hovered in the main view.
 * @returns {{ action: 'allow' } | { action: 'deny', urlToLoad?: string }}
 */
function resolveWindowOpen( url, targetURL ) {
	// If the URL trying to open a new window is the Google Social login link, allow new window to open
	if ( isGoogleLoginPopup( url ) ) {
		return { action: 'allow' };
	}

	// Links like Post Preview in the editor open a blank window, so use the hovered link instead.
	// Chromium turns links it blocks (e.g. `file:`) into `about:blank#blocked`, which must not
	// fall back to the hovered link.
	const urlToLoad = url === 'about:blank' || url === '' ? targetURL : url;

	return isWebURL( urlToLoad ) ? { action: 'deny', urlToLoad } : { action: 'deny' };
}

module.exports = { resolveWindowOpen };
