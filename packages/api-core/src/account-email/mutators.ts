import { wpcom } from '../wpcom-fetcher';
import type { SendVerificationEmailResponse } from './types';

export async function sendVerificationEmail(): Promise< SendVerificationEmailResponse > {
	return await wpcom.req.post( {
		path: '/me/send-verification-email',
		apiVersion: '1.1',
	} );
}
