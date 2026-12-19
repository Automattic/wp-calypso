import { wpcom } from '../wpcom-fetcher';
import type { QrCodeAppLoginStatus } from './types';

const KNOWN_STATUSES: ReadonlyArray< QrCodeAppLoginStatus[ 'status' ] > = [
	'pending',
	'scanned',
	'approved',
	'consumed',
	'expired',
	'rejected',
];

function isQrCodeAppLoginStatus( raw: unknown ): raw is QrCodeAppLoginStatus {
	if ( ! raw || typeof raw !== 'object' ) {
		return false;
	}
	const status = ( raw as { status?: unknown } ).status;
	return (
		typeof status === 'string' &&
		KNOWN_STATUSES.includes( status as QrCodeAppLoginStatus[ 'status' ] )
	);
}

export async function fetchQrCodeAppLoginStatus( token: string ): Promise< QrCodeAppLoginStatus > {
	const data = await wpcom.req.get(
		{ path: '/auth/qr-code-app/status', apiNamespace: 'wpcom/v2' },
		{ token }
	);
	if ( ! isQrCodeAppLoginStatus( data ) ) {
		throw new Error( `Unrecognized QR code app login status payload: ${ JSON.stringify( data ) }` );
	}
	return data;
}
