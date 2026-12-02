const { ipcMain: ipc, clipboard } = require( 'electron' );
const log = require( '../../lib/logger' )( 'desktop:clipboard' );
const { isTrustedSender, policies } = require( '../../lib/trusted-sender' );

module.exports = function () {
	ipc.on( 'copy-text-to-clipboard', ( event, text ) => {
		if ( ! isTrustedSender( event, 'copy-text-to-clipboard', policies.WORDPRESS_COM ) ) {
			return;
		}
		log.info( 'Copying text to clipboard: ', text );
		try {
			clipboard.writeText( text );
		} catch ( e ) {
			log.error( 'Failed to write to clipboard: ', e );
		}
	} );
};
