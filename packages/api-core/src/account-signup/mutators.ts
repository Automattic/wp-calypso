import { wpcom } from '../wpcom-fetcher';
import type {
	NewUserRequest,
	NewUserResponse,
	SignupValidationResponse,
	ValidateSignupUserParams,
} from './types';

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
