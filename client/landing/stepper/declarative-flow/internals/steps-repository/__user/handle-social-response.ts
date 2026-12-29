import { useCallback, useEffect, useRef, useState, type JSX } from 'react';
import {
	isMcpExistingAccountNotice,
	recordMcpAccountCreation,
} from 'calypso/blocks/signup-form/mcp-oauth';
import { PreSignUpUserData, SocialAuthParams } from 'calypso/lib/signup/api/type';
import { useCreateAccountMutation } from './use-create-user-mutation';
import { useErrorNotice } from './use-error-notice';
import type { McpOAuthAttempt } from 'calypso/lib/login/mcp-oauth-attempt';

/**
 * Handle Social service authentication flow result (Google, GitHub and Apple Login)
 */
export const useHandleSocialResponse = (
	flowName: string,
	mcpOAuthAttempt: McpOAuthAttempt | null
) => {
	const [ recentSocialAuthAttemptParams, setRecentSocialAuthAttemptParams ] =
		useState< SocialAuthParams >();
	const [ socialAttempt, setSocialAttempt ] = useState< McpOAuthAttempt | null >( null );
	const currentAttempt = useRef( mcpOAuthAttempt );
	useEffect( () => {
		currentAttempt.current = mcpOAuthAttempt;
	}, [ mcpOAuthAttempt ] );

	const { mutate: createAccount, data: accountCreateResponse, error } = useCreateAccountMutation();
	const [ storedRedirectToFromBeforeLoggingIn, setRedirectTo ] = useState< string >(
		window.location.href
	);

	const notice: false | JSX.Element = useErrorNotice( {
		error,
		recentSocialAuthAttemptParams,
		mcpOAuthAttempt: socialAttempt === mcpOAuthAttempt ? socialAttempt : null,
	} );

	/**
	 * Handle Social service authentication flow result (OAuth2 or OpenID Connect)
	 * @param service      The name of the social service
	 * @param access_token An OAuth2 access token
	 * @param id_token     (Optional) a JWT id_token which contains the signed user info
	 *                              So our server doesn't have to request the user profile on its end.
	 * @param userData     (Optional) extra user information that can be used to create a new account
	 * @param attempt      The signup that initiated the request, for analytics only.
	 */
	const handleSocialResponse = useCallback(
		(
			service: string,
			access_token: string,
			id_token: string | null = null,
			userData: PreSignUpUserData | null,
			attempt: McpOAuthAttempt | null = null
		) => {
			const storedRedirectTo = window.sessionStorage.getItem( 'signup_redirect_to' );

			if ( storedRedirectTo ) {
				setRedirectTo( storedRedirectTo );
				window.sessionStorage.removeItem( 'signup_redirect_to' );
			}

			setRecentSocialAuthAttemptParams( { service, access_token, id_token } );
			setSocialAttempt( attempt );

			const request = {
				service,
				access_token,
				id_token,
				userData,
				flowName,
				lastKnownFlow: flowName,
				recaptchaDidntLoad: false,
				recaptchaFailed: false,
				recaptchaToken: '',
			};
			recordMcpAccountCreation( attempt, service, 'started' );
			return createAccount( request, {
				onSettled: ( response, failure ) => {
					if ( ! attempt || currentAttempt.current !== attempt ) {
						return;
					}
					if ( isMcpExistingAccountNotice( failure ) || isMcpExistingAccountNotice( response ) ) {
						// Only the notice's login link confirms the switch.
						return;
					}
					if ( failure || ( response && 'error' in response ) ) {
						recordMcpAccountCreation( attempt, service, 'failure' );
					} else if ( response?.bearer_token && typeof response.created_account === 'boolean' ) {
						recordMcpAccountCreation(
							attempt,
							service,
							response.created_account ? 'success' : 'switch'
						);
					}
				},
			} );
		},
		[ createAccount, flowName ]
	);

	return {
		handleSocialResponse,
		notice,
		storedRedirectToFromBeforeLoggingIn,
		accountCreateResponse,
		recentSocialAuthAttemptParams,
	};
};
