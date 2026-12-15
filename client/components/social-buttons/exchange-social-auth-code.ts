import config from '@automattic/calypso-config';
import { postLoginRequest } from 'calypso/state/login/utils';
import type { SocialService } from './utils';

export type ExchangeCodeForTokenResponse = {
	service: string;
	access_token: string;
};

/**
 * Trades the one-time code a redirect social login comes back with for the service's token.
 */
export async function exchangeSocialAuthCode(
	service: SocialService,
	authCode: string,
	authState: string
): Promise< ExchangeCodeForTokenResponse > {
	const response = await postLoginRequest( 'exchange-social-auth-code', {
		service,
		auth_code: authCode,
		state: authState,
		client_id: config( 'wpcom_signup_id' ),
		client_secret: config( 'wpcom_signup_key' ),
	} );
	const { access_token } = response?.body?.data as ExchangeCodeForTokenResponse;

	return { access_token, service };
}
