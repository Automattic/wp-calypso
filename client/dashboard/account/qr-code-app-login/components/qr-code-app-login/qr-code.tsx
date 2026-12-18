import { addQueryArgs } from '@wordpress/url';
import { QRCodeSVG } from 'qrcode.react';
import type { QrCodeAppLoginToken } from '@automattic/api-core';

const DEEP_LINK_BASE = 'woocommerce://qr-login';

interface Props {
	token: QrCodeAppLoginToken;
	size?: number;
}

export default function QRCode( { token, size = 300 }: Props ) {
	const value = addQueryArgs( DEEP_LINK_BASE, {
		token: token.token,
		encrypted: token.encrypted,
	} );
	// The margin keeps a light quiet zone around the code in dark mode, which scanners need.
	return <QRCodeSVG value={ value } size={ size } level="M" includeMargin />;
}

export function QRCodePlaceholder() {
	return <div className="qr-code-app-login__placeholder" />;
}
