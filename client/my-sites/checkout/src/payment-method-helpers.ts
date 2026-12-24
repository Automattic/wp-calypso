import { createUser } from '@automattic/api-core';
import config from '@automattic/calypso-config';
import i18n from 'i18n-calypso';
import { getBlackboxApiKey } from 'calypso/blocks/login/utils/blackbox-sdk';
import { getBlackboxSessionId } from 'calypso/blocks/login/utils/get-blackbox-session-id';
import { recordGoogleRecaptchaAction } from 'calypso/lib/analytics/recaptcha';
import { getLocaleSlug } from 'calypso/lib/i18n-utils';
import getToSAcceptancePayload from 'calypso/lib/tos-acceptance-tracking';
import wp from 'calypso/lib/wp';
import { stringifyBody } from 'calypso/state/login/utils';
import type { NewSiteParams } from './types/payment-processors';
import type { NewUserResponse } from '@automattic/api-core';

function isBlackboxUserlessCheckoutEnabled() {
	return (
		!! getBlackboxApiKey() &&
		config.isEnabled( 'blackbox' ) &&
		config.isEnabled( 'blackbox-userless-checkout' )
	);
}

function resetBlackbox() {
	try {
		window.Blackbox?.reset?.();
	} catch {
		// Blackbox must never block checkout.
	}
}

async function createAccountCallback( response: NewUserResponse ): Promise< void > {
	if ( ! response.bearer_token ) {
		return;
	}

	// Log in the user
	wp.loadToken( response.bearer_token );
	const url = 'https://wordpress.com/wp-login.php';
	const bodyObj = {
		authorization: 'Bearer ' + response.bearer_token,
		log: response.username,
	};

	await globalThis.fetch( url, {
		method: 'POST',
		redirect: 'manual',
		credentials: 'include',
		headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
		body: stringifyBody( bodyObj ),
	} );
}

export async function createAccount( {
	signupFlowName,
	email,
	siteId,
	defaultSiteParams,
	shouldCreateSite = true,
	recaptchaClientId,
}: {
	signupFlowName: string;
	email: string | undefined;
	siteId: number | undefined;
	/** Used when the flow before checkout saved no `siteParams`. */
	defaultSiteParams?: NewSiteParams;
	/** Off when the buyer gets no site with the account, whatever `siteParams` say. */
	shouldCreateSite?: boolean;
	recaptchaClientId: number | undefined;
} ): Promise< NewUserResponse > {
	let newSiteParams;
	if ( shouldCreateSite ) {
		try {
			newSiteParams = JSON.parse( window.localStorage.getItem( 'siteParams' ) || '{}' );
		} catch ( err ) {
			newSiteParams = {};
		}
		if ( defaultSiteParams && ! Object.keys( newSiteParams ?? {} ).length ) {
			newSiteParams = defaultSiteParams;
		}
	}

	const isRecaptchaLoaded = typeof recaptchaClientId === 'number';

	let recaptchaToken = undefined;
	let recaptchaError = undefined;

	if ( isRecaptchaLoaded ) {
		recaptchaToken = await recordGoogleRecaptchaAction(
			recaptchaClientId,
			'calypso/signup/formSubmit'
		);

		if ( ! recaptchaToken ) {
			recaptchaError = 'recaptcha_failed';
		}
	} else {
		recaptchaError = 'recaptcha_didnt_load';
	}

	const blogName = newSiteParams?.blog_name;
	const blackboxApiKey = getBlackboxApiKey();
	const blackboxSessionId =
		blackboxApiKey && isBlackboxUserlessCheckoutEnabled()
			? await getBlackboxSessionId( blackboxApiKey, undefined, 'signup' )
			: undefined;

	if ( blackboxSessionId === null ) {
		throw new DOMException(
			String( i18n.translate( 'Checkout is no longer active. Please try again.' ) ),
			'AbortError'
		);
	}

	try {
		const response = await createUser( {
			email,
			'g-recaptcha-error': recaptchaError,
			'g-recaptcha-response': recaptchaToken || undefined,
			is_passwordless: true,
			extra: { username_hint: blogName },
			signup_flow_name: signupFlowName,
			validate: false,
			new_site_params: newSiteParams,
			should_create_site: shouldCreateSite && ! siteId,
			locale: getLocaleSlug(),
			client_id: config( 'wpcom_signup_id' ),
			client_secret: config( 'wpcom_signup_key' ),
			tos: getToSAcceptancePayload(),
			...( blackboxSessionId && {
				blackbox_session_id: blackboxSessionId,
			} ),
		} );

		if ( ! response?.success ) {
			throw new Error( 'Failed to create account' );
		}

		createAccountCallback( response );
		return response;
	} catch ( error ) {
		if ( isBlackboxUserlessCheckoutEnabled() ) {
			resetBlackbox();
		}
		const errorMessage = ( error as Error )?.message
			? getErrorMessage( error as Error )
			: ( error as string );
		throw new Error( errorMessage, { cause: error } );
	}
}

function getErrorMessage( { error, message }: { error?: string; message: string } ): string {
	switch ( error ) {
		case 'already_taken':
		case 'already_active':
		case 'email_exists':
			return String( i18n.translate( 'An account with this email address already exists.' ) );
		default:
			return message;
	}
}
