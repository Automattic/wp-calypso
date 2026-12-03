const { BrowserWindow, ipcMain: ipc } = require( 'electron' );
const log = require( '../../lib/logger' )( 'desktop:printer' );
const { isTrustedSender, policies } = require( '../../lib/trusted-sender' );

module.exports = function () {
	ipc.on( 'print', function ( event, title, contents ) {
		if ( ! isTrustedSender( event, 'print', policies.WORDPRESS_COM ) ) {
			return;
		}

		let printer = new BrowserWindow( { width: 350, height: 300, title: title } );

		log.info( `Printing contents '${ title }'...` );

		const file = 'data:text/html;charset=UTF-8,' + encodeURIComponent( contents );
		printer.loadURL( file );

		printer.webContents.on( 'dom-ready', function () {
			const options = { silent: false }; // ask the user for print settings
			setTimeout( function () {
				printer.webContents.print( options, ( success, error ) => {
					if ( ! success ) {
						log.error( 'Failed to print: ', error );
					}
				} );
			}, 500 );
		} );

		printer.on( 'closed', function () {
			printer = null;
		} );
	} );
};
