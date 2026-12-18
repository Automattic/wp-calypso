import {
	approveQrCodeAppLogin,
	createQrCodeAppLoginToken,
	fetchQrCodeAppLoginStatus,
} from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';

export const qrCodeAppLoginTokenMutation = () =>
	mutationOptions( {
		meta: { statId: 'qr-code-app-login-token' },
		mutationFn: createQrCodeAppLoginToken,
	} );

// Each token is polled once and thrown away, so nothing is kept between mounts.
export const qrCodeAppLoginStatusQuery = ( token: string ) =>
	queryOptions( {
		queryKey: [ 'qr-code-app-login', 'status', token ],
		queryFn: () => fetchQrCodeAppLoginStatus( token ),
		staleTime: 0,
		gcTime: 0,
		meta: { persist: false },
	} );

export const qrCodeAppLoginApproveMutation = () =>
	mutationOptions( {
		meta: { statId: 'qr-code-app-login-approve' },
		mutationFn: approveQrCodeAppLogin,
	} );
