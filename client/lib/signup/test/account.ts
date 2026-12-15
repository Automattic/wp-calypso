/**
 * @vitest-environment jsdom
 */
import config from '@automattic/calypso-config';
import nock from 'nock';
import { vi } from 'vitest';
import * as signupAnalytics from 'calypso/lib/analytics/signup';
import { getLocaleSlug } from 'calypso/lib/i18n-utils';
import { createAccount } from 'calypso/lib/signup/api/account';
import getToSAcceptancePayload from 'calypso/lib/tos-acceptance-tracking';
import * as storageUtils from 'calypso/signup/storageUtils';

describe( 'signup api createAccount() social path', () => {
	afterEach( () => {
		document.cookie = 'tk_ai=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
		window.sessionStorage.clear();
		nock.cleanAll();
		vi.restoreAllMocks();
	} );

	test( 'sends the expected /users/social/new payload (signup_flow_name TBD) and records registration', async () => {
		let capturedBody: Record< string, unknown > | undefined;
		const recordRegistrationSpy = vi
			.spyOn( signupAnalytics, 'recordRegistration' )
			.mockImplementation( () => {} );
		const setSignupIsNewUserSpy = vi
			.spyOn( storageUtils, 'setSignupIsNewUser' )
			.mockImplementation( () => {} );

		document.cookie = 'tk_ai=api-anon-id';
		window.sessionStorage.setItem( 'signup_email_tracking_consent', 'false' );

		nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/users/social/new', ( body ) => {
				capturedBody = body;
				return true;
			} )
			.reply( 200, {
				bearer_token: 'google-bearer',
				username: 'stepperuser',
				user_id: '888',
				email: 'stepper@example.com',
				created_account: true,
			} );

		const response = await createAccount( {
			userData: null,
			flowName: 'onboarding',
			lastKnownFlow: 'onboarding',
			service: 'google',
			access_token: 'google-access',
			id_token: 'google-id',
			recaptchaDidntLoad: false,
			recaptchaFailed: false,
			recaptchaToken: '',
		} );

		expect( capturedBody ).toEqual( {
			service: 'google',
			access_token: 'google-access',
			id_token: 'google-id',
			signup_flow_name: 'TBD',
			locale: getLocaleSlug(),
			client_id: config( 'wpcom_signup_id' ),
			client_secret: config( 'wpcom_signup_key' ),
			tos: getToSAcceptancePayload(),
			anon_id: 'api-anon-id',
			email_tracking: false,
		} );
		expect( window.sessionStorage.getItem( 'signup_email_tracking_consent' ) ).toBeNull();
		expect( recordRegistrationSpy ).toHaveBeenCalledTimes( 1 );
		expect( recordRegistrationSpy ).toHaveBeenCalledWith( {
			userData: {
				ID: '888',
				username: 'stepperuser',
				email: 'stepper@example.com',
			},
			flow: 'onboarding',
			type: 'social',
		} );
		expect( setSignupIsNewUserSpy ).toHaveBeenCalledWith( '888' );
		expect( response ).toMatchObject( {
			username: 'stepperuser',
			bearer_token: 'google-bearer',
			created_account: true,
		} );
	} );

	test( 'forgets consent and skips recordRegistration and setSignupIsNewUser when created_account is false', async () => {
		const recordRegistrationSpy = vi
			.spyOn( signupAnalytics, 'recordRegistration' )
			.mockImplementation( () => {} );
		const setSignupIsNewUserSpy = vi
			.spyOn( storageUtils, 'setSignupIsNewUser' )
			.mockImplementation( () => {} );

		window.sessionStorage.setItem( 'signup_email_tracking_consent', 'true' );

		nock( 'https://public-api.wordpress.com' ).post( '/rest/v1.1/users/social/new' ).reply( 200, {
			bearer_token: 'existing-bearer',
			username: 'existinguser',
			user_id: '999',
			email: 'existing@example.com',
			created_account: false,
		} );

		const response = await createAccount( {
			userData: null,
			flowName: 'onboarding',
			lastKnownFlow: 'onboarding',
			service: 'google',
			access_token: 'google-access',
			id_token: 'google-id',
			recaptchaDidntLoad: false,
			recaptchaFailed: false,
			recaptchaToken: '',
		} );

		expect( window.sessionStorage.getItem( 'signup_email_tracking_consent' ) ).toBeNull();
		expect( recordRegistrationSpy ).not.toHaveBeenCalled();
		expect( setSignupIsNewUserSpy ).not.toHaveBeenCalled();
		expect( response ).toMatchObject( {
			username: 'existinguser',
			created_account: false,
		} );
	} );
} );
