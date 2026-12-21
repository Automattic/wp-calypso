import { getTracksAnonymousUserId } from '@automattic/calypso-analytics';
import config from '@automattic/calypso-config';
import { getLocaleSlug } from 'calypso/lib/i18n-utils';
import {
	forgetSavedEmailTrackingConsent,
	getEmailTrackingConsentPayload,
} from 'calypso/lib/signup/email-tracking-consent';
import {
	extractSocialAccountIdentity,
	postSocialAccountRequest,
	recordSocialAccountRegistration,
} from 'calypso/lib/signup/social-account';
import getToSAcceptancePayload from 'calypso/lib/tos-acceptance-tracking';
import wpcom from 'calypso/lib/wp';
import { setSignupIsNewUser } from 'calypso/signup/storageUtils';
import type {
	AccountCreationAPIResponse,
	CreateAccountParams,
	CreateWPCOMAccountParams,
} from './type';

function recordNewAccountCreation( params: {
	response: AccountCreationAPIResponse;
	flowName: string;
	signupType: 'social' | 'default';
} ) {
	if ( ! ( 'error' in params.response ) ) {
		const { response, flowName, signupType } = params;
		const urlParams = new URLSearchParams( window.location.search );
		const variationName = urlParams.get( 'variationName' );

		recordSocialAccountRegistration( {
			response,
			flow: variationName ? `${ flowName }-${ variationName }` : flowName,
			type: signupType,
		} );
	}
}

function createNewAccount( {
	userData,
	flowName,
	recaptchaDidntLoad,
	recaptchaFailed,
	recaptchaToken,
}: CreateWPCOMAccountParams ) {
	return wpcom.req.post(
		'/users/new',
		Object.assign(
			{},
			userData,
			{
				validate: false,
				signup_flow_name: flowName,
				// url sent in the confirmation email
				// jetpack_redirect: queryArgs.jetpack_redirect,
				locale: getLocaleSlug(),
				client_id: config( 'wpcom_signup_id' ),
				client_secret: config( 'wpcom_signup_key' ),
				tos: getToSAcceptancePayload(),
				anon_id: getTracksAnonymousUserId(),
				...getEmailTrackingConsentPayload(),
			},
			recaptchaDidntLoad ? { 'g-recaptcha-error': 'recaptcha_didnt_load' } : null,
			recaptchaFailed ? { 'g-recaptcha-error': 'recaptcha_failed' } : null,
			recaptchaToken ? { 'g-recaptcha-response': recaptchaToken } : null
		)
	);
}

export async function createAccount( {
	userData,
	flowName,
	service,
	access_token,
	id_token,
	recaptchaDidntLoad,
	recaptchaFailed,
	recaptchaToken,
}: CreateAccountParams ): Promise< AccountCreationAPIResponse > {
	let response: AccountCreationAPIResponse;

	if ( service ) {
		response = await postSocialAccountRequest< AccountCreationAPIResponse >( {
			service,
			access_token,
			id_token,
			signup_flow_name: 'TBD',
			userData,
		} );
		forgetSavedEmailTrackingConsent();
	} else {
		response = await createNewAccount( {
			userData,
			flowName,
			recaptchaDidntLoad,
			recaptchaFailed,
			recaptchaToken,
		} );
	}

	// Handling special case where users log in via social using signup form.
	if (
		'error' in response ||
		( service && response && 'created_account' in response && ! response?.created_account )
	) {
		return { ...response };
	}

	const { ID: userId } = extractSocialAccountIdentity( response );
	recordNewAccountCreation( {
		response,
		flowName,
		signupType: service ? 'social' : 'default',
	} );

	setSignupIsNewUser( userId );

	return { ...response };
}
