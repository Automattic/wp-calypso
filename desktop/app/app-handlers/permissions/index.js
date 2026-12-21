import { app, session } from 'electron';
import makeLogger from '../../lib/logger';
import { isTrustedUrl, policies } from '../../lib/trusted-sender/is-trusted-url';

const log = makeLogger( 'desktop:permissions' );

// Browsers grant these to any page without a prompt.
const ALWAYS_ALLOWED = new Set( [ 'clipboard-sanitized-write', 'fullscreen' ] );

const ALLOWED_FOR_TRUSTED = new Set( [ 'notifications' ] );

const EXTERNAL_PROTOCOLS = new Set( [ 'mailto:', 'tel:', 'sms:' ] );

function isAllowedExternalUrl( externalUrl ) {
	try {
		return EXTERNAL_PROTOCOLS.has( new URL( externalUrl ).protocol );
	} catch {
		return false;
	}
}

/**
 * Electron grants every permission unless the app says otherwise, so decide here instead.
 * @param {string} permission
 * @param {Object} context
 * @param {string} context.requestingUrl URL or origin of the frame asking for the permission.
 * @param {string} [context.topLevelUrl] URL or origin of the page that frame is in, if known.
 * @param {string} [context.externalUrl] URL an `openExternal` request wants the OS to open.
 * @returns {boolean}
 */
export function isPermissionAllowed( permission, { requestingUrl, topLevelUrl, externalUrl } ) {
	if ( ALWAYS_ALLOWED.has( permission ) ) {
		return true;
	}
	if ( permission === 'openExternal' ) {
		return isAllowedExternalUrl( externalUrl );
	}
	return (
		ALLOWED_FOR_TRUSTED.has( permission ) &&
		isTrustedUrl( requestingUrl, policies.WORDPRESS_COM ) &&
		( ! topLevelUrl || isTrustedUrl( topLevelUrl, policies.WORDPRESS_COM ) )
	);
}

export function requestHandler( webContents, permission, callback, details ) {
	const requestingUrl = details?.requestingUrl ?? '';
	const allowed = isPermissionAllowed( permission, {
		requestingUrl,
		topLevelUrl: webContents?.getURL?.(),
		externalUrl: details?.externalURL,
	} );
	if ( ! allowed ) {
		log.info( `Denied permission '${ permission }' requested by '${ requestingUrl }'` );
	}
	callback( allowed );
}

export function checkHandler( webContents, permission, requestingOrigin, details ) {
	return isPermissionAllowed( permission, {
		requestingUrl: requestingOrigin,
		topLevelUrl: details?.embeddingOrigin,
	} );
}

export function deviceHandler() {
	return false;
}

export default function () {
	app.on( 'ready', () => {
		session.defaultSession.setPermissionRequestHandler( requestHandler );
		session.defaultSession.setPermissionCheckHandler( checkHandler );
		session.defaultSession.setDevicePermissionHandler( deviceHandler );
	} );
}
