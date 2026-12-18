import { wpcom } from '../wpcom-fetcher';
import type { ApproveQrCodeAppLoginArgs, QrCodeAppLoginToken } from './types';

export async function createQrCodeAppLoginToken(): Promise< QrCodeAppLoginToken > {
	return wpcom.req.post( {
		path: '/auth/qr-code-app/token',
		apiNamespace: 'wpcom/v2',
	} );
}

export async function approveQrCodeAppLogin( {
	token,
	chosenNumber,
}: ApproveQrCodeAppLoginArgs ): Promise< { status: 'approved' } > {
	return wpcom.req.post(
		{ path: '/auth/qr-code-app/approve', apiNamespace: 'wpcom/v2' },
		{ token, chosen_number: chosenNumber }
	);
}
