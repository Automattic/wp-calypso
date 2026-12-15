import { getTracksAnonymousUserId } from '@automattic/calypso-analytics';
import config from '@automattic/calypso-config';
import { recordRegistration } from 'calypso/lib/analytics/signup';
import { getLocaleSlug } from 'calypso/lib/i18n-utils';
import {
	forgetSavedEmailTrackingConsent,
	getEmailTrackingConsentPayloadForSocialLogin,
} from 'calypso/lib/signup/email-tracking-consent';
import getToSAcceptancePayload from 'calypso/lib/tos-acceptance-tracking';
import wpcom from 'calypso/lib/wp';

export interface SocialAccountRequestParams {
	service?: string;
	access_token?: string;
	id_token?: string | null;
	signup_flow_name: string;
	locale?: string | null;
	userData?: Record< string, unknown > | null;
}

export interface SocialAccountIdentityFallback {
	ID?: string | number;
	username?: string;
	email?: string;
	user_email?: string;
}

export interface SocialAccountSuccessResponse {
	username?: string;
	signup_sandbox_username?: string;
	user_id?: string | number;
	signup_sandbox_user_id?: string | number;
	email?: string;
	bearer_token?: string;
	created_account?: boolean;
	marketing_price_group?: string;
}

export function postSocialAccountRequest< TResponse = SocialAccountSuccessResponse >(
	{
		service,
		access_token,
		id_token,
		signup_flow_name,
		locale = getLocaleSlug(),
		userData,
	}: SocialAccountRequestParams,
	callback?: ( error: unknown, response: TResponse ) => void
): Promise< TResponse > {
	const payload = {
		service,
		access_token,
		...( id_token !== undefined && { id_token } ),
		signup_flow_name,
		locale,
		client_id: config( 'wpcom_signup_id' ),
		client_secret: config( 'wpcom_signup_key' ),
		...userData,
		tos: getToSAcceptancePayload(),
		anon_id: getTracksAnonymousUserId(),
		...getEmailTrackingConsentPayloadForSocialLogin(),
	};

	if ( callback ) {
		return wpcom.req.post( '/users/social/new', payload, callback );
	}

	return wpcom.req.post( '/users/social/new', payload );
}

export function extractSocialAccountIdentity(
	response?: SocialAccountSuccessResponse | null,
	userData?: SocialAccountIdentityFallback | null
) {
	return {
		ID: response?.signup_sandbox_user_id || response?.user_id || userData?.ID,
		username: response?.signup_sandbox_username || response?.username || userData?.username,
		email: response?.email || userData?.email || userData?.user_email,
	};
}

export function recordSocialAccountRegistration( {
	response,
	flow,
	userData,
	type = 'social',
}: {
	response?: SocialAccountSuccessResponse | null;
	flow: string;
	userData?: SocialAccountIdentityFallback | null;
	type?: 'social' | 'default';
} ) {
	const registrationUserData = extractSocialAccountIdentity( response, userData );
	recordRegistration( {
		userData: registrationUserData,
		flow,
		type,
	} );
	return registrationUserData;
}

export async function createSocialAccountAndRecord( {
	flow,
	...requestParams
}: SocialAccountRequestParams & { flow?: string } ) {
	const response = await postSocialAccountRequest<
		SocialAccountSuccessResponse & { error?: string }
	>( requestParams );
	const { username } = extractSocialAccountIdentity(
		response,
		requestParams.userData as SocialAccountIdentityFallback | null | undefined
	);
	const bearerToken = response?.bearer_token;

	if ( ! username || ! bearerToken ) {
		return {
			response,
			username,
			bearerToken,
		};
	}

	forgetSavedEmailTrackingConsent();

	if ( ! response?.error && response?.created_account !== false ) {
		recordSocialAccountRegistration( {
			response,
			flow: flow ?? requestParams.signup_flow_name,
			userData: requestParams.userData as SocialAccountIdentityFallback | null | undefined,
		} );
	}

	return {
		response,
		username,
		bearerToken,
	};
}
