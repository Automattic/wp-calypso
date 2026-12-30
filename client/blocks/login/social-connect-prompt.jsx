import { Button, Card } from '@automattic/components';
import { Spinner } from '@wordpress/components';
import { localize } from 'i18n-calypso';
import { Component } from 'react';
import { connect } from 'react-redux';
import AppleIcon from 'calypso/components/social-icons/apple';
import ChatGPTIcon from 'calypso/components/social-icons/chatgpt';
import GoogleIcon from 'calypso/components/social-icons/google';
import SocialLogo from 'calypso/components/social-logo';
import { recordMcpOAuthStep } from 'calypso/lib/login/mcp-oauth-step';
import { getMcpOAuthLoginAttempt } from 'calypso/login/mcp-oauth-context';
import { recordTracksEventWithClientId as recordTracksEvent } from 'calypso/state/analytics/actions';
import { connectSocialUser } from 'calypso/state/login/actions';
import {
	getSocialAccountLinkAuthInfo,
	getSocialAccountLinkEmail,
	getSocialAccountLinkService,
	getRedirectToSanitized,
} from 'calypso/state/login/selectors';
import getCurrentQueryArguments from 'calypso/state/selectors/get-current-query-arguments';
import { clearStoredClaudeConnectorRedirect } from './utils/claude-connector';
import {
	getSocialServiceLabel,
	isAutoConnectSocialLinkingService,
	isSocialGrantInvalidError,
} from './utils/focused-social-linking';
import { clearPendingSocialLink } from './utils/pending-social-link';
import { getSocialLinkFallbackRedirect } from './utils/social-link-redirect';

import './social-connect-prompt.scss';

class SocialConnectPrompt extends Component {
	// The account owner already proved it on the focused link screen (code, password or second
	// factor), so asking them to click "Connect" again adds nothing. ChatGPT still asks.
	state = {
		isAutoConnecting: Boolean(
			this.props.linkingSocialAuthInfo &&
			isAutoConnectSocialLinkingService( this.props.linkingSocialService )
		),
	};

	hasAutoConnected = false;

	componentDidMount() {
		this.recordLinkChoice();
		if ( ! this.state.isAutoConnecting || this.hasAutoConnected ) {
			return;
		}

		this.hasAutoConnected = true;
		this.connect( { isAutomatic: true } ).then( ( isConnected ) => {
			// A failed connect leaves the prompt and its button for a retry under the error notice.
			// A successful one keeps the spinner up while the browser leaves.
			if ( ! isConnected ) {
				this.setState( { isAutoConnecting: false } );
			}
		} );
	}

	componentDidUpdate() {
		this.recordLinkChoice();
	}

	componentWillUnmount() {
		this.activeQuery = null;
	}

	recordLinkChoice() {
		const { currentQuery, linkingSocialService } = this.props;
		this.activeQuery = currentQuery;
		if (
			this.state.isAutoConnecting ||
			this.choiceShownFor === currentQuery ||
			! linkingSocialService
		) {
			return;
		}
		this.choiceShownFor = currentQuery;
		this.captureMcpLinkSteps( 'manual' )( 'link_choice', 'shown' );
	}

	captureMcpLinkSteps( entry ) {
		const { currentQuery, linkingSocialService } = this.props;
		const attempt = getMcpOAuthLoginAttempt( currentQuery );
		return ( step, result ) => {
			if ( attempt && currentQuery === this.activeQuery ) {
				recordMcpOAuthStep( attempt, {
					step,
					result,
					method: linkingSocialService === 'paypal' ? 'other' : linkingSocialService,
					entry,
					path: 'linking',
					...( result === 'failure' && { reason: 'link_failed' } ),
				} );
			}
		};
	}

	connect( { isAutomatic = false } = {} ) {
		const { linkingSocialAuthInfo, linkingSocialService, onSuccess, redirectTo } = this.props;

		const effectiveRedirectTo = getSocialLinkFallbackRedirect( redirectTo, linkingSocialService );

		const attempt = getMcpOAuthLoginAttempt( this.props.currentQuery );
		const record = this.captureMcpLinkSteps( isAutomatic ? 'auto' : 'manual' );
		if ( ! isAutomatic ) {
			record( 'link_choice', 'selected' );
		}
		record( 'link', 'started' );
		return this.props.connectSocialUser( linkingSocialAuthInfo, effectiveRedirectTo ).then(
			() => {
				record( 'link', 'success' );
				if ( linkingSocialService === 'claude' ) {
					clearStoredClaudeConnectorRedirect();
				}
				clearPendingSocialLink();
				this.props.recordTracksEvent( 'calypso_login_social_connect_success', {
					social_account_type: linkingSocialService,
					...( isAutomatic && { is_automatic: true } ),
				} );

				onSuccess( ...( attempt ? [ undefined, attempt ] : [] ) );
				return true;
			},
			( error ) => {
				record( 'link', 'failure' );
				// The server no longer holds the grant, or won't link it into this account: retrying
				// can't succeed, so a later page load shouldn't bring the link back either.
				if ( isSocialGrantInvalidError( error?.code ) ) {
					clearPendingSocialLink();
				}
				this.props.recordTracksEvent( 'calypso_login_social_connect_failure', {
					social_account_type: linkingSocialService,
					error_code: error.code,
					// The ChatGPT server message is neutral, but keep it out of analytics regardless.
					...( linkingSocialService !== 'chatgpt' && { error_message: error.message } ),
					...( isAutomatic && { is_automatic: true } ),
				} );
				return false;
			}
		);
	}

	handleClick = ( event ) => {
		event.preventDefault();
		this.props.recordTracksEvent( 'calypso_login_social_connect_button_click', {
			social_account_type: this.props.linkingSocialService,
		} );
		this.connect();
	};

	render() {
		if ( this.state.isAutoConnecting ) {
			return (
				<Card className="login__social-connect-prompt">
					<div className="login__social-connect-prompt-loader" role="status" aria-live="polite">
						<Spinner />
						<span>
							{ this.props.translate( 'Connecting your %(service)s account…', {
								args: { service: getSocialServiceLabel( this.props.linkingSocialService ) },
							} ) }
						</span>
					</div>
				</Card>
			);
		}

		return (
			<Card className="login__social-connect-prompt">
				<div className="login__social-connect-prompt-logos">
					{ this.props.linkingSocialService === 'google' && (
						<GoogleIcon className="login__social-connect-prompt-logo is-google" />
					) }
					{ this.props.linkingSocialService === 'apple' && (
						<AppleIcon className="login__social-connect-prompt-logo is-apple" />
					) }
					{ this.props.linkingSocialService === 'chatgpt' && (
						<ChatGPTIcon className="login__social-connect-prompt-logo is-chatgpt" />
					) }
					<svg
						className="login__social-connect-prompt-dots"
						width="48px"
						height="4px"
						viewBox="0 0 48 4"
						xmlns="http://www.w3.org/2000/svg"
					>
						<g stroke="none" fill="none" fillRule="evenodd">
							<circle fill="#C8D7E2" cx="2" cy="2" r="2" />
							<circle fill="#C8D7E2" cx="13" cy="2" r="2" />
							<circle fill="#C8D7E2" cx="24" cy="2" r="2" />
							<circle fill="#74DCFC" cx="35" cy="2" r="2" />
							<circle fill="#C8D7E2" cx="46" cy="2" r="2" />
						</g>
					</svg>
					<SocialLogo className="login__social-connect-prompt-logo" icon="wordpress" />
				</div>

				<div className="login__social-connect-prompt-message">
					{ this.props.linkingSocialEmail
						? this.props.translate(
								'Connect your WordPress.com account to the %(service)s account %(email)s. ' +
									'You will be able to use %(service)s to log in to WordPress.com.',
								{
									args: {
										service: getSocialServiceLabel( this.props.linkingSocialService ),
										email: this.props.linkingSocialEmail,
									},
									comment:
										'%(service)s is a login provider such as Google, Apple or GitHub. %(email)s is the email address of the account at that provider.',
								}
							)
						: this.props.translate(
								'Connect your WordPress.com account to your %(service)s profile. ' +
									'You will be able to use %(service)s to log in to WordPress.com.',
								{
									args: {
										service: getSocialServiceLabel( this.props.linkingSocialService ),
									},
								}
							) }
				</div>

				<div className="login__social-connect-prompt-action">
					<Button primary onClick={ this.handleClick }>
						{ this.props.translate( 'Connect' ) }
					</Button>
				</div>
			</Card>
		);
	}
}

export default connect(
	( state ) => ( {
		currentQuery: getCurrentQueryArguments( state ),
		linkingSocialAuthInfo: getSocialAccountLinkAuthInfo( state ),
		linkingSocialEmail: getSocialAccountLinkEmail( state ),
		linkingSocialService: getSocialAccountLinkService( state ),
		redirectTo: getRedirectToSanitized( state ),
	} ),
	{
		connectSocialUser,
		recordTracksEvent,
	}
)( localize( SocialConnectPrompt ) );
