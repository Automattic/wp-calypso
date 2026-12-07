const { ipcMain: ipc } = require( 'electron' );
const { isTrustedSender, policies } = require( '../../lib/trusted-sender' );

module.exports = function ( { view } ) {
	ipc.on( 'toggle-dev-tools', function ( event ) {
		if ( ! isTrustedSender( event, 'toggle-dev-tools', policies.WORDPRESS_COM ) ) {
			return;
		}
		view.webContents.toggleDevTools();
	} );
};
