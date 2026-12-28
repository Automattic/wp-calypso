import { wpcom } from '../wpcom-fetcher';
import type { PasswordValidationResponse } from './types';

export async function validatePassword( password: string ): Promise< PasswordValidationResponse > {
	return await wpcom.req.post( '/me/settings/password/validate', { password } );
}
