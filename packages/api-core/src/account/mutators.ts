import { postWpLoginAction } from '../wp-login';
import { wpcom } from '../wpcom-fetcher';
import type {
	LogoutUserArgs,
	LogoutUserResponse,
	NewUserRequest,
	NewUserResponse,
	SignupValidationResponse,
	ValidateSignupUserParams,
} from './types';

export async function logoutUser( data: LogoutUserArgs ): Promise< LogoutUserResponse > {
	const { data: response } = await postWpLoginAction< LogoutUserResponse >(
		'logout-endpoint',
		data
	);
	return response ?? {};
}

/**
 * Creates a WordPress.com account.
 */
export const createUser = ( body: NewUserRequest ): Promise< NewUserResponse > => {
	return wpcom.req.post( { path: '/users/new', body } );
};

export async function validateSignupUser(
	params: ValidateSignupUserParams
): Promise< SignupValidationResponse > {
	return await wpcom.req.post( { path: '/signups/validation/user/', body: params } );
}
