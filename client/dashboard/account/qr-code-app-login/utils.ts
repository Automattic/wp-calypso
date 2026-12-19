import { logToLogstash } from '@automattic/api-core';
import config from '@automattic/calypso-config';

type Step = 'create-token' | 'status' | 'approve';

export type QrCodeAppLoginError = Error & { code?: string };

export function logQrCodeAppLoginError( step: Step, error: QrCodeAppLoginError ) {
	logToLogstash( {
		feature: 'calypso_client',
		message: `qr-code-app-login: ${ step } failed`,
		severity: config( 'env_id' ) === 'production' ? 'error' : 'debug',
		extra: {
			env: config( 'env_id' ),
			type: 'qr_code_app_login',
			step,
			code: error.code ?? 'unknown',
			message: error.message,
		},
	} ).catch( () => {} );
}
