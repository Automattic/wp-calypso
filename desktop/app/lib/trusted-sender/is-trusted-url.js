const path = require( 'path' );
const { fileURLToPath } = require( 'url' );
const assets = require( '../assets' );
const Config = require( '../config' );

// Only Calypso and the Dashboard use `window.electron`. Users' sites on `*.wordpress.com` must not.
const WORDPRESS_COM_ORIGINS = [ 'https://wordpress.com', 'https://my.wordpress.com' ];

function isWordPressComUrl( { origin } ) {
	return WORDPRESS_COM_ORIGINS.includes( origin ) || origin === new URL( Config.baseURL() ).origin;
}

function normalizePath( filePath ) {
	const resolved = path.resolve( filePath );
	return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function isAppPageUrl( url, appPages ) {
	if ( url.protocol !== 'file:' || ! appPages.length ) {
		return false;
	}
	let filePath;
	try {
		filePath = normalizePath( fileURLToPath( url ) );
	} catch {
		return false;
	}
	return appPages.some( ( page ) => normalizePath( assets.getPath( page ) ) === filePath );
}

/**
 * Whether a page at `url` may use the main process over IPC.
 * @param {string} url URL of the frame that sent the message.
 * @param {Object} [policy] Who is trusted. Nothing is by default.
 * @param {string[]} [policy.appPages] File names in `public_desktop` that are trusted.
 * @param {boolean} [policy.wordPressCom] Whether Calypso and the Dashboard are trusted.
 * @returns {boolean} Whether the page is trusted.
 */
function isTrustedUrl( url, { appPages = [], wordPressCom = false } = {} ) {
	let parsed;
	try {
		parsed = new URL( url );
	} catch {
		return false;
	}
	return ( wordPressCom && isWordPressComUrl( parsed ) ) || isAppPageUrl( parsed, appPages );
}

const policies = {
	WORDPRESS_COM: { wordPressCom: true },
	APP_CONFIG: {
		wordPressCom: true,
		appPages: [ 'index.html', 'about.html', 'magic-links-unsupported.html' ],
	},
	TITLE_BAR: { appPages: [ 'index.html' ] },
	ABOUT: { appPages: [ 'about.html' ] },
	PREFERENCES: { appPages: [ 'preferences.html' ] },
	MAGIC_LINK: { appPages: [ 'magic-links-unsupported.html' ] },
};

module.exports = { isTrustedUrl, policies };
