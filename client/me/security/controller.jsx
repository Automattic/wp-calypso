import { createElement } from 'react';
import QRCodeAppLoginPage from 'calypso/me/qr-code-app-login';

export function qrCodeAppLogin( context, next ) {
	context.primary = createElement( QRCodeAppLoginPage, {} );
	next();
}
