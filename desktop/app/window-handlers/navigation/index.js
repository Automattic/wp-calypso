const { ipcMain, shell, systemPreferences } = require( 'electron' );
const ipc = require( '../../lib/calypso-commands' );
const Config = require( '../../lib/config' );
const isCalypso = require( '../../lib/is-calypso' );
const log = require( '../../lib/logger' )( 'desktop:navigation' );
const session = require( '../../lib/session' ).default;
const { isTrustedSender, policies } = require( '../../lib/trusted-sender' );

const webBase = Config.baseURL();

module.exports = function ( { view, window } ) {
	ipcMain.on( 'back-button-clicked', ( event ) => {
		if ( ! isTrustedSender( event, 'back-button-clicked', policies.TITLE_BAR ) ) {
			return;
		}
		log.info( `User clicked 'go back'...` );
		view.webContents.goBack();
	} );

	ipcMain.on( 'forward-button-clicked', ( event ) => {
		if ( ! isTrustedSender( event, 'forward-button-clicked', policies.TITLE_BAR ) ) {
			return;
		}
		log.info( `User clicked 'go forward'...` );
		view.webContents.goForward();
	} );

	ipcMain.on( 'home-button-clicked', ( event ) => {
		if ( ! isTrustedSender( event, 'home-button-clicked', policies.TITLE_BAR ) ) {
			return;
		}
		log.info( `User clicked 'go home'...` );
		if ( session.isLoggedIn() ) {
			if ( isCalypso( view ) ) {
				ipc.showMySites( view );
			} else {
				view.webContents.loadURL( webBase + 'sites' );
			}
		} else {
			view.webContents.loadURL( Config.loginURL() );
		}
	} );

	ipcMain.on( 'magic-link-set-password', ( event ) => {
		if ( ! isTrustedSender( event, 'magic-link-set-password', policies.MAGIC_LINK ) ) {
			return;
		}
		shell.openExternal( 'https://wordpress.com/me/security' );
	} );

	if ( process.platform === 'darwin' ) {
		ipcMain.on( 'title-bar-double-click', ( event ) => {
			if ( ! isTrustedSender( event, 'title-bar-double-click', policies.TITLE_BAR ) ) {
				return;
			}
			const action = systemPreferences.getUserDefault( 'AppleActionOnDoubleClick', 'string' );
			if ( action === 'None' ) {
				return;
			}
			if ( action === 'Minimize' ) {
				return window.minimize();
			}
			if ( window.isMaximized() ) {
				return window.unmaximize();
			}
			return window.maximize();
		} );
	}
};
