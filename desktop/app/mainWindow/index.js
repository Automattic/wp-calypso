const { app, BrowserWindow, BrowserView, ipcMain: ipc } = require( 'electron' );
const { getPath } = require( '../lib/assets' );
const Config = require( '../lib/config' );
const log = require( '../lib/logger' )( 'desktop:runapp' );
const { isNonDesktopLoginUrl } = require( '../lib/login' );
const platform = require( '../lib/platform' );
const SessionManager = require( '../lib/session' ).default;
const Settings = require( '../lib/settings' );
const settingConstants = require( '../lib/settings/constants' );
const System = require( '../lib/system' );
const { isTrustedSender, policies } = require( '../lib/trusted-sender' );
const { isWordPressComUrl } = require( '../lib/wordpress-com-url' );

/**
 * Module variables
 */
const TITLE_BAR_HEIGHT = 38;

let mainWindow = null;

function getInitialUrl() {
	let appUrl = Config.loginURL();
	if ( process.env.CI || process.env.WP_DESKTOP_DEBUG ) {
		return appUrl;
	}

	const lastLocation = Settings.getSetting( settingConstants.LAST_LOCATION );
	if ( ! lastLocation || ! isWordPressComUrl( lastLocation ) ) {
		return appUrl;
	}

	log.info( `Will use last location as initial URL: ${ lastLocation }` );
	appUrl = lastLocation;

	if ( Config.oauthLoginEnabled && isNonDesktopLoginUrl( appUrl ) ) {
		appUrl = Config.loginURL();
		log.info(
			`Last location pointed to the regular login URL, will use the desktop login URL instead: ${ appUrl }`
		);
	}
	return appUrl;
}

function showAppWindow() {
	const preloadFile = getPath( 'preload.js' );
	const appUrl = getInitialUrl();
	log.info( 'Loading app (' + appUrl + ') in mainWindow' );

	const windowConfig = Settings.getSettingGroup( Config.mainWindow, null );
	windowConfig.webPreferences.spellcheck = Settings.getSetting( 'spellcheck-enabled' );
	windowConfig.webPreferences.preload = preloadFile;
	windowConfig.webPreferences.nativeWindowOpen = true;

	const bounds = {
		...{ width: 1200, height: 800 },
		...Settings.getSettingGroup( {}, 'window', [ 'x', 'y', 'width', 'height' ] ),
	};

	// Allow insecure content only in debug mode
	if ( process.env.WP_DESKTOP_DEBUG ) {
		windowConfig.webPreferences.allowRunningInsecureContent = true;
	}

	if ( process.platform === 'linux' ) {
		windowConfig.icon = getPath( 'linux-icon.png' );
	}

	mainWindow = new BrowserWindow( {
		...windowConfig,
		...bounds,
		...{
			frame: process.platform !== 'darwin',
			titleBarStyle: 'hiddenInset',
		},
	} );

	const mainView = new BrowserView( windowConfig );

	mainWindow.webContents.loadURL( `file://${ getPath( 'index.html' ) }` );

	mainWindow.setBrowserView( mainView );
	mainView.setBounds( {
		x: 0,
		y: TITLE_BAR_HEIGHT,
		width: bounds.width,
		height: bounds.height - TITLE_BAR_HEIGHT,
	} );

	// Windows and Linux don't resize properly and require extra space added to fit properly after resize.
	mainWindow.on( 'resize', function () {
		setTimeout( () => {
			const newBounds = mainWindow.getBounds();
			const boundsPadding = { width: 0, height: TITLE_BAR_HEIGHT };
			if ( process.platform === 'win32' ) {
				boundsPadding.width = 15;
				boundsPadding.height = TITLE_BAR_HEIGHT + 55;
			}
			if ( process.platform === 'linux' ) {
				boundsPadding.width = 1;
				boundsPadding.height = TITLE_BAR_HEIGHT + 25;
			}

			mainView.setBounds( {
				x: 0,
				y: TITLE_BAR_HEIGHT,
				width: newBounds.width - boundsPadding.width,
				height: newBounds.height - boundsPadding.height,
			} );
		}, 10 );
	} );

	// The window's own webContents renders the title bar, so Electron gives it the keyboard
	// every time the window is activated. Hand it to the content view instead, otherwise the
	// user cannot type anywhere until the app restarts. See DOTAPP-7.
	mainWindow.on( 'focus', function () {
		if ( ! mainView.webContents.isDestroyed() ) {
			mainView.webContents.focus();
		}
	} );

	SessionManager.init( mainWindow );

	mainView.webContents.on( 'did-finish-load', function () {
		mainView.webContents.send( 'app-config', System.getDetails() );

		ipc.on( 'mce-contextmenu', function ( ev ) {
			if ( ! isTrustedSender( ev, 'mce-contextmenu', policies.WORDPRESS_COM ) ) {
				return;
			}
			mainView.webContents.send( 'mce-contextmenu', ev );
		} );
	} );

	mainView.webContents.session.webRequest.onBeforeRequest( function ( details, callback ) {
		if (
			! process.env.WP_DESKTOP_DEBUG &&
			details.resourceType === 'script' &&
			details.url.startsWith( 'http://' )
		) {
			log.info(
				'Redirecting http request ' + details.url + ' to ' + details.url.replace( 'http', 'https' )
			);
			callback( { redirectURL: details.url.replace( 'http', 'https' ) } );
		} else {
			callback( {} );
		}
	} );

	mainView.webContents.session.webRequest.onHeadersReceived( function ( details, callback ) {
		// always allow previews to be loaded in iframes
		if ( details.resourceType === 'subFrame' ) {
			const headers = Object.assign( {}, details.responseHeaders );
			Object.keys( headers ).forEach( function ( name ) {
				if ( name.toLowerCase() === 'x-frame-options' ) {
					delete headers[ name ];
				}
			} );
			callback( {
				cancel: false,
				responseHeaders: headers,
			} );
			return;
		}
		callback( { cancel: false } );
	} );

	// The preload scripts only expose `window.electron` when this returns the config.
	ipc.handle( 'get-config', ( event ) => {
		if ( ! isTrustedSender( event, 'get-config', policies.APP_CONFIG ) ) {
			return null;
		}
		return Config.toRenderer();
	} );

	ipc.handle( 'get-settings', ( event ) => {
		if ( ! isTrustedSender( event, 'get-settings', policies.PREFERENCES ) ) {
			return null;
		}
		return Settings.toRenderer();
	} );

	log.info( `Loading URL: '${ appUrl }'` );
	void mainView.webContents.loadURL( appUrl );

	mainWindow.on( 'close', function () {
		const currentURL = mainView.webContents.getURL();
		log.info( `Closing main window, last location: '${ currentURL }'` );
		Settings.saveSetting( settingConstants.LAST_LOCATION, currentURL );
	} );

	mainWindow.on( 'closed', function () {
		log.info( 'Window closed' );
		mainWindow = null;
	} );

	const appWindow = { view: mainView, window: mainWindow };
	require( '../window-handlers/login' )( appWindow );
	require( '../window-handlers/incoming-urls' )( appWindow );
	require( '../window-handlers/failed-to-load' )( appWindow );
	require( '../window-handlers/login-status' )( appWindow );
	require( '../window-handlers/notifications' )( appWindow );
	require( '../window-handlers/external-links' )( appWindow );
	require( '../window-handlers/window-saver' )( appWindow );
	require( '../window-handlers/debug-tools' )( appWindow );
	require( '../window-handlers/spellcheck' )( appWindow );
	require( '../window-handlers/navigation' )( appWindow );
	require( '../window-handlers/clipboard' )( appWindow );
	require( '../window-handlers/unsaved-changes' )( appWindow );

	platform.setMainWindow( appWindow );

	return mainWindow;
}

module.exports = function () {
	app.on( 'ready', showAppWindow );
};
