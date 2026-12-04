import config from '@automattic/calypso-config';
import { Button, Card } from '@automattic/components';
import { capitalize } from '@automattic/js-utils';
import { localize } from 'i18n-calypso';
import PropTypes from 'prop-types';
import { Component } from 'react';
import { connect } from 'react-redux';
import AppleIcon from 'calypso/components/social-icons/apple';
import GoogleIcon from 'calypso/components/social-icons/google';
import SocialLogo from 'calypso/components/social-logo';
import { recordTracksEventWithClientId as recordTracksEvent } from 'calypso/state/analytics/actions';
import { connectSocialUser } from 'calypso/state/login/actions';
import {
	getSocialAccountLinkAuthInfo,
	getSocialAccountLinkEmail,
	getSocialAccountLinkService,
	getRedirectToSanitized,
} from 'calypso/state/login/selectors';
import {
	clearStoredClaudeConnectorRedirect,
	getStoredClaudeConnectorRedirect,
} from './utils/claude-connector';

import './social-connect-prompt.scss';

class SocialConnectPrompt extends Component {
	static propTypes = {
		linkingSocialAuthInfo: PropTypes.object,
		linkingSocialEmail: PropTypes.string,
		linkingSocialService: PropTypes.string,
		onSuccess: PropTypes.func.isRequired,
		redirectTo: PropTypes.string,
		translate: PropTypes.func.isRequired,
	};

	handleClick = ( event ) => {
		const { linkingSocialAuthInfo, linkingSocialService, onSuccess, redirectTo } = this.props;

		event.preventDefault();

		const effectiveRedirectTo =
			! redirectTo && linkingSocialService === 'claude' && config.isEnabled( 'sign-in-with-claude' )
				? getStoredClaudeConnectorRedirect() || redirectTo
				: redirectTo;

		this.props.connectSocialUser( linkingSocialAuthInfo, effectiveRedirectTo ).then(
			() => {
				if ( linkingSocialService === 'claude' ) {
					clearStoredClaudeConnectorRedirect();
				}
				this.props.recordTracksEvent( 'calypso_login_social_connect_success', {
					social_account_type: linkingSocialService,
				} );

				onSuccess();
			},
			( error ) => {
				this.props.recordTracksEvent( 'calypso_login_social_connect_failure', {
					social_account_type: linkingSocialService,
					error_code: error.code,
					error_message: error.message,
				} );
			}
		);
	};

	render() {
		return (
			<Card className="login__social-connect-prompt">
				<div className="login__social-connect-prompt-logos">
					{ this.props.linkingSocialService === 'google' && (
						<GoogleIcon className="login__social-connect-prompt-logo is-google" />
					) }
					{ this.props.linkingSocialService === 'apple' && (
						<AppleIcon className="login__social-connect-prompt-logo is-apple" />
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
										service: capitalize( this.props.linkingSocialService ),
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
										service: capitalize( this.props.linkingSocialService ),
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
