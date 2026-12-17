const { ipcMain: ipc } = require( 'electron' );
const { isTrustedSender, policies } = require( '../../lib/trusted-sender' );
const WindowManager = require( '../../lib/window-manager' );

ipc.on( 'secrets', function ( ev, which ) {
	if ( ! isTrustedSender( ev, 'secrets', policies.ABOUT ) ) {
		return;
	}

	which = parseInt( which, 10 );

	if ( which === 0 ) {
		WindowManager.openSecret();
	} else if ( which === 1 ) {
		WindowManager.openWapuu();
	}
} );

module.exports = function () {};
