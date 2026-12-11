const log = require( '../logger' )( 'desktop:trusted-sender' );
const { isTrustedUrl, policies } = require( './is-trusted-url' );

/**
 * Checks that an IPC message comes from a page allowed to send it, and logs a warning if not.
 * Any page loaded in the main view runs the preload script, including third-party sites.
 * @param {Object} event The `ipcMain` listener or handler event.
 * @param {string} channel The IPC channel, for the log.
 * @param {Object} policy One of `policies`.
 * @returns {boolean} Whether the sender is trusted.
 */
function isTrustedSender( event, channel, policy ) {
	const url = event?.senderFrame?.url ?? '';
	if ( isTrustedUrl( url, policy ) ) {
		return true;
	}
	log.warn( `Ignored '${ channel }' IPC message from an untrusted sender: '${ originOf( url ) }'` );
	return false;
}

function originOf( url ) {
	try {
		const { origin, protocol } = new URL( url );
		return origin === 'null' ? protocol : origin;
	} catch {
		return '(no URL)';
	}
}

module.exports = { isTrustedSender, policies };
