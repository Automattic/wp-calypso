import config from '@automattic/calypso-config';
import { getUrlParts, isAllowedRedirectUrl, isSameOrigin } from '@automattic/calypso-url';
import { localize } from 'i18n-calypso';
import PropTypes from 'prop-types';
import { Component } from 'react';
import { connect } from 'react-redux';
import Notice from 'calypso/components/notice';
import NoticeAction from 'calypso/components/notice/notice-action';
import { getSignupUrl } from 'calypso/lib/login';
import { cancelChatGPTConnector } from 'calypso/login/chatgpt-connector/redirect';
import { getChatGPTConnectorRedirect } from 'calypso/login/chatgpt-connector/storage';
import { recordTracksEventWithClientId as recordTracksEvent } from 'calypso/state/analytics/actions';
import {
	getRequestError,
	getTwoFactorAuthRequestError,
	getCreateSocialAccountError,
	getRequestSocialAccountError,
	getRedirectToOriginal,
	getSocialAccountIsLinking,
	getSocialAccountLinkService,
} from 'calypso/state/login/selectors';
import { getCurrentOAuth2Client } from 'calypso/state/oauth2-clients/ui/selectors';
import getCurrentQueryArguments from 'calypso/state/selectors/get-current-query-arguments';
import getCurrentRoute from 'calypso/state/selectors/get-current-route';
import { isSocialGrantInvalidError } from './utils/focused-social-linking';
import { getSocialLinkFallbackRedirect } from './utils/social-link-redirect';

const CONTINUE_HOSTS = [ 'wordpress.com', 'public-api.wordpress.com' ];

const isSafeContinueUrl = ( url ) => {
	if ( ! url ) {
		return false;
	}

	if ( url.startsWith( '/' ) && ! url.startsWith( '//' ) ) {
		// Resolving also rejects `/\host`, which browsers read as protocol-relative.
		return isSameOrigin( url );
	}

	return getUrlParts( url ).protocol === 'https:' && isAllowedRedirectUrl( url, CONTINUE_HOSTS );
};

function ConnectorFailure( { destination, translate } ) {
	return (
		<Notice
			status="is-error"
			showDismiss={ false }
			text={ translate( 'We couldn’t complete sign-in. Please try again from ChatGPT.' ) }
		>
			<NoticeAction
				href={ destination + '&decline=1' }
				onClick={ ( event ) => {
					event.preventDefault();
					cancelChatGPTConnector( destination );
				} }
			>
				{ translate( 'Return to ChatGPT' ) }
			</NoticeAction>
		</Notice>
	);
}
const GRANT_INVALID_SERVICES = { claude_grant_invalid: 'claude', grant_invalid: 'chatgpt' };

class ErrorNotice extends Component {
	// Terminal login failures clear storage before the notice renders. Retain only the decline action.
	connectorDestination = getChatGPTConnectorRedirect();

	static propTypes = {
		createAccountError: PropTypes.object,
		requestAccountError: PropTypes.object,
		requestError: PropTypes.object,
		twoFactorAuthRequestError: PropTypes.object,
		locale: PropTypes.string,
	};

	componentDidUpdate( prevProps ) {
		const receiveNewError = ( key ) => this.props[ key ] !== prevProps[ key ];

		if (
			receiveNewError( 'createAccountError' ) ||
			receiveNewError( 'requestAccountError' ) ||
			receiveNewError( 'requestError' ) ||
			receiveNewError( 'twoFactorAuthRequestError' )
		) {
			window.scrollTo( 0, 0 );
		}
	}

	getCreateAccountError() {
		const { createAccountError } = this.props;

		if ( createAccountError && createAccountError.code !== 'unknown_user' ) {
			return createAccountError;
		}

		return null;
	}

	getError() {
		const { requestAccountError, requestError, twoFactorAuthRequestError } = this.props;

		return (
			requestError ||
			twoFactorAuthRequestError ||
			requestAccountError ||
			this.getCreateAccountError()
		);
	}

	getSignupUrl() {
		const { currentQuery, currentRoute, oauth2Client, locale } = this.props;
		const { pathname } = getUrlParts( window.location.href );

		return getSignupUrl( currentQuery, currentRoute, oauth2Client, locale, pathname );
	}

	render() {
		const error = this.getError();

		if ( ! error || ( error.field && error.field !== 'global' ) || ! error.message ) {
			return null;
		}

		/*
		 * The user_exists error is caught in SocialLoginForm.
		 * The relevant messages are displayed inline in LoginForm.
		 */
		if ( error.code === 'user_exists' ) {
			return null;
		}

		// LoginForm offers to create an account or log in instead. A signup returning through the
		// login callback keeps the notice.
		if (
			error.code === 'unknown_user' &&
			error.service === 'claude' &&
			config.isEnabled( 'sign-in-with-claude' ) &&
			! window.sessionStorage?.getItem( 'signup_redirect_to' )
		) {
			return null;
		}

		let message = error.message;

		const signupUrl = this.getSignupUrl();

		if ( error.code === 'unknown_user' && signupUrl ) {
			message = this.props.translate(
				// The first part of this message replicates error.message from the API.
				"Hmm, we can't find a WordPress.com account for that social login. Please double check your information and try again." +
					' Alternatively, you can {{a}}sign up for a new account{{/a}}.',
				{
					components: {
						a: (
							<a
								href={ signupUrl }
								onClick={ () => {
									this.props.recordTracksEvent(
										'calypso_login_social_unknown_user_signup_link_click'
									);
								} }
							/>
						),
					},
				}
			);
		}

		// Account closed error from the API contains HTML, so set a custom message for that case
		if ( error.code === 'deleted_user' ) {
			message = this.props.translate(
				'This account has been closed. ' +
					'If you believe your account was closed in error, please {{a}}contact us{{/a}}.',
				{
					components: {
						a: (
							<a
								href={ config( 'login_url' ) + '?action=recovery' }
								target="_blank"
								rel="noopener noreferrer"
							/>
						),
					},
				}
			);
		}

		const { isLinking, redirectTo, translate } = this.props;
		const grantService = Object.prototype.hasOwnProperty.call( GRANT_INVALID_SERVICES, error.code )
			? GRANT_INVALID_SERVICES[ error.code ]
			: null;
		const continueRedirectTo = grantService
			? getSocialLinkFallbackRedirect( redirectTo, grantService )
			: redirectTo;
		const canContinue =
			isSocialGrantInvalidError( error.code ) &&
			isLinking &&
			isSafeContinueUrl( continueRedirectTo );

		const notice = (
			<Notice status="is-error" showDismiss={ false } text={ message }>
				{ canContinue && (
					<NoticeAction
						href={ continueRedirectTo }
						onClick={ () => {
							this.props.recordTracksEvent( 'calypso_login_social_connect_error_continue_click', {
								social_account_type: 'claude',
								error_code: error.code,
							} );
						} }
					>
						{ translate( 'Continue' ) }
					</NoticeAction>
				) }
			</Notice>
		);

		if (
			this.connectorDestination &&
			config.isEnabled( 'sign-in-with-chatgpt' ) &&
			( this.props.currentRoute?.startsWith( '/log-in/chatgpt/callback' ) ||
				this.props.linkingService === 'chatgpt' ) &&
			[ 'grant_invalid', 'email_unverified', 'sign_in_failed', 'link_conflict' ].includes(
				error.code
			)
		) {
			return <ConnectorFailure destination={ this.connectorDestination } translate={ translate } />;
		}
		return notice;
	}
}

export default connect(
	( state ) => ( {
		createAccountError: getCreateSocialAccountError( state ),
		requestAccountError: getRequestSocialAccountError( state ),
		requestError: getRequestError( state ),
		twoFactorAuthRequestError: getTwoFactorAuthRequestError( state ),
		currentQuery: getCurrentQueryArguments( state ),
		currentRoute: getCurrentRoute( state ),
		oauth2Client: getCurrentOAuth2Client( state ),
		isLinking: getSocialAccountIsLinking( state ),
		linkingService: getSocialAccountLinkService( state ),
		redirectTo: getRedirectToOriginal( state ),
	} ),
	{
		recordTracksEvent,
	}
)( localize( ErrorNotice ) );
