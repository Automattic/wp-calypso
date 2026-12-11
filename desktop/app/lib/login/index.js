/**
 * Tells whether a URL points to the regular login page.
 * This is useful in places where we need to send the user to the desktop app's
 * login page (/log-in/desktop), instead of the regular login page.
 * @param url string
 * @returns {boolean}
 */
function isNonDesktopLoginUrl( url ) {
	let path;
	try {
		const u = new URL( url );
		path = u.pathname.replace( u.search, '' );
	} catch ( e ) {
		return false;
	}
	return path === '/log-in' || path === '/log-in/';
}

/**
 * Tells whether a URL is the link the desktop login page uses to start the login
 * in the external browser, on the site the app loads.
 * @param {string} url The URL being navigated to.
 * @param {string} baseURL The base URL of the site the app loads.
 * @returns {boolean}
 */
function isDesktopStartLoginUrl( url, baseURL ) {
	try {
		const u = new URL( url );
		return u.origin === new URL( baseURL ).origin && u.pathname === '/desktop-start-login';
	} catch ( e ) {
		return false;
	}
}

module.exports = { isNonDesktopLoginUrl, isDesktopStartLoginUrl };
