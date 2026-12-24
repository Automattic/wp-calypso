import { browserLocation } from '@automattic/calypso-url';
import { useTranslate } from 'i18n-calypso';
import { recordMcpAccountCreation } from 'calypso/blocks/signup-form/mcp-oauth';
import Notice from 'calypso/dashboard/components/notice';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { storeSocialConnectHandoff } from 'calypso/lib/login/social-connect-handoff-storage';
import { login } from 'calypso/lib/paths';
import { addQueryArgs } from 'calypso/lib/url';
import { useDispatch } from 'calypso/state';
import { recordTracksEventWithClientId } from 'calypso/state/analytics/actions';
import type { McpOAuthAttempt } from 'calypso/lib/login/mcp-oauth-attempt';
import type { AccountCreateReturn, SocialAuthParams } from 'calypso/lib/signup/api/type';
type Props = {
	mcpOAuthAttempt?: McpOAuthAttempt | null;
	error: ( Error & AccountCreateReturn ) | null;
	recentSocialAuthAttemptParams?: SocialAuthParams;
};

export function useErrorNotice( {
	error: errorResponse,
	recentSocialAuthAttemptParams,
	mcpOAuthAttempt,
}: Props ) {
	const translate = useTranslate();
	const dispatch = useDispatch();
	const loginLink = login( {
		signupUrl: window.location.pathname + window.location.search,
		redirectTo: window.location.pathname + window.location.search,
	} );

	if ( errorResponse && 'error' in errorResponse ) {
		const recordSwitch = () =>
			recordMcpAccountCreation( mcpOAuthAttempt, recentSocialAuthAttemptParams?.service, 'switch' );
		let noticeText: React.ReactNode =
			errorResponse?.message || translate( 'Something went wrong. Please try again.' );

		if ( errorResponse.error === 'user_exists' ) {
			noticeText = translate(
				'We found a WordPress.com account with the email "%(email)s". ' +
					'{{a}}Log in to connect it{{/a}}, or use a different email to sign up.',
				{
					args: { email: errorResponse.data?.email },
					components: {
						a: (
							<a
								href={ loginLink }
								onClick={ ( event ) => {
									event.preventDefault();
									recordTracksEvent( 'calypso_signup_social_existing_user_login_link_click' );
									const email = errorResponse.data?.email;
									if ( email && recentSocialAuthAttemptParams?.service ) {
										storeSocialConnectHandoff( {
											email,
											service: recentSocialAuthAttemptParams.service,
											access_token: recentSocialAuthAttemptParams.access_token,
											id_token: recentSocialAuthAttemptParams.id_token,
										} );
									}
									recordSwitch();
									browserLocation.assign(
										email ? addQueryArgs( { email_address: email }, loginLink ) : loginLink
									);
								} }
							/>
						),
					},
				}
			);
		} else if ( errorResponse.error === '2FA_enabled' ) {
			noticeText = (
				<>
					{ errorResponse.message }
					&nbsp;
					{ translate( '{{a}}Log in now{{/a}} to finish signing up.', {
						components: {
							a: (
								<a
									href={ loginLink }
									onClick={ () => {
										recordSwitch();
										dispatch( recordTracksEventWithClientId( 'calypso_signup_login_midflow' ) );
									} }
								/>
							),
						},
					} ) }
				</>
			);
		}

		return <Notice variant="error">{ noticeText }</Notice>;
	}

	return false;
}
