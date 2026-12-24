import { recordTracksEvent } from '@automattic/calypso-analytics';
import config from '@automattic/calypso-config';
import { Card } from '@automattic/components';
import { localizeUrl } from '@automattic/i18n-utils';
import clsx from 'clsx';
import { localize } from 'i18n-calypso';
import { Component } from 'react';
import { connect } from 'react-redux';
import SocialToS from 'calypso/blocks/authentication/social/social-tos.jsx';
import {
	GoogleSocialButton,
	AppleLoginButton,
	GithubSocialButton,
	PayPalSocialButton,
	ChatGPTSocialButton,
	ClaudeSocialButton,
	UsernameOrEmailButton,
} from 'calypso/components/social-buttons';
import { saveEmailTrackingConsentForSocialLogin } from 'calypso/lib/signup/email-tracking-consent';
import { getMcpSignupReturn } from 'calypso/login/mcp-oauth-context';
import { isWpccFlow } from 'calypso/signup/is-flow';
import { errorNotice } from 'calypso/state/notices/actions';
import { getCurrentOAuth2Client } from 'calypso/state/oauth2-clients/ui/selectors';
import getCurrentRoute from 'calypso/state/selectors/get-current-route';
import { McpSignupView, recordMcpSignupSelection } from './mcp-oauth';

class SocialSignupForm extends Component {
	static defaultProps = {
		compact: false,
	};

	// Redirect buttons process the initial query. Keep onError stable so a render cannot
	// repeat the exchange, and return nothing so the button still shows its notice.
	mcpReturnAttempt = getMcpSignupReturn( this.props.mcpOAuthAttempt );
	state = { mcpReturnFailed: false };

	handleProviderError = () => {
		if ( this.mcpReturnAttempt && this.mcpReturnAttempt === this.props.mcpOAuthAttempt ) {
			this.setState( { mcpReturnFailed: true } );
		}
	};

	handleSignup = (
		result,
		origin = getMcpSignupReturn( this.mcpReturnAttempt, result.service )
	) => {
		const { handleResponse } = this.props;

		recordTracksEvent( 'calypso_signup_social_button_success', {
			social_account_type: result.service,
		} );

		window.sessionStorage?.removeItem( 'login_redirect_to' );

		// Keep telemetry separate from the user data sent to the account endpoint.
		handleResponse(
			result.service,
			result.access_token,
			result.id_token,
			result,
			origin && origin === this.props.mcpOAuthAttempt ? origin : null
		);
	};

	trackSignupAndRememberRedirect = ( event ) => {
		const service = event.currentTarget.getAttribute( 'data-social-service' );
		const { oauth2Client, redirectToAfterLoginUrl, showErrorNotice, translate } = this.props;

		recordMcpSignupSelection( this.props.mcpOAuthAttempt, service );
		recordTracksEvent( 'calypso_signup_social_button_click', {
			social_account_type: service,
			client_id: oauth2Client?.id,
		} );

		saveEmailTrackingConsentForSocialLogin();

		try {
			if ( redirectToAfterLoginUrl && typeof window !== 'undefined' ) {
				window.sessionStorage.setItem( 'signup_redirect_to', redirectToAfterLoginUrl );
			}
		} catch ( error ) {
			showErrorNotice(
				translate(
					'Error accessing sessionStorage. {{a}}Please check your browser settings{{/a}}.',
					{
						components: {
							a: (
								<a
									href={ localizeUrl( 'https://wordpress.com/support/browser-issues/' ) }
									target="_blank"
									rel="noreferrer"
								/>
							),
						},
					}
				)
			);
		}
	};

	getSocialButtons() {
		const {
			socialServiceResponse,
			flowName,
			setCurrentStep,
			isSocialFirst,
			shouldShowEmailButton,
			showEnvelopeIcon,
			hideClaude,
			hideChatGPT,
		} = this.props;

		return [
			{
				service: 'google',
				enabled: true,
				button: (
					<GoogleSocialButton
						key="social-signup-button-google"
						mcpOAuthAttempt={ this.props.mcpOAuthAttempt }
						onError={ this.handleProviderError }
						responseHandler={ this.handleSignup }
						onClick={ this.trackSignupAndRememberRedirect }
					/>
				),
			},
			{
				service: 'apple',
				enabled: true,
				button: (
					<AppleLoginButton
						key="social-signup-button-apple"
						mcpOAuthAttempt={ this.props.mcpOAuthAttempt }
						responseHandler={ this.handleSignup }
						onClick={ this.trackSignupAndRememberRedirect }
						socialServiceResponse={ socialServiceResponse }
						queryString={ isWpccFlow( flowName ) ? window?.location?.search?.slice( 1 ) : '' }
					/>
				),
			},
			{
				service: 'claude',
				enabled: config.isEnabled( 'sign-in-with-claude' ) && ! hideClaude,
				button: (
					<ClaudeSocialButton
						key="social-signup-button-claude"
						mcpOAuthAttempt={ this.props.mcpOAuthAttempt }
						onError={ this.handleProviderError }
						responseHandler={ this.handleSignup }
						onClick={ this.trackSignupAndRememberRedirect }
						socialServiceResponse={ socialServiceResponse }
					/>
				),
			},
			{
				service: 'chatgpt',
				enabled: config.isEnabled( 'sign-in-with-chatgpt' ) && ! hideChatGPT,
				button: (
					<ChatGPTSocialButton
						key="social-signup-button-chatgpt"
						mcpOAuthAttempt={ this.props.mcpOAuthAttempt }
						onError={ this.handleProviderError }
						responseHandler={ this.handleSignup }
						onClick={ this.trackSignupAndRememberRedirect }
						socialServiceResponse={ socialServiceResponse }
					/>
				),
			},
			{
				service: 'github',
				enabled: true,
				button: (
					<GithubSocialButton
						key="social-signup-button-github"
						mcpOAuthAttempt={ this.props.mcpOAuthAttempt }
						onError={ this.handleProviderError }
						responseHandler={ this.handleSignup }
						onClick={ this.trackSignupAndRememberRedirect }
					/>
				),
			},
			{
				service: 'paypal',
				enabled: config.isEnabled( 'sign-in-with-paypal' ),
				button: (
					<PayPalSocialButton
						key="social-signup-button-paypal"
						mcpOAuthAttempt={ this.props.mcpOAuthAttempt }
						onError={ this.handleProviderError }
						responseHandler={ this.handleSignup }
						onClick={ this.trackSignupAndRememberRedirect }
					/>
				),
			},
			{
				service: 'email',
				enabled: isSocialFirst && shouldShowEmailButton !== false,
				button: (
					<UsernameOrEmailButton
						key="social-signup-button-email"
						onClick={ () => {
							recordMcpSignupSelection( this.props.mcpOAuthAttempt, 'email' );
							setCurrentStep( 'email' );
						} }
						showEnvelopeIcon={ showEnvelopeIcon }
					/>
				),
			},
		];
	}

	getFilteredSocialButtons() {
		const { allowedSocialServices } = this.props;
		const socialButtons = this.getSocialButtons();

		if ( ! allowedSocialServices ) {
			return socialButtons;
		}

		// Map allowedSocialServices to buttons (preserves order from config)
		// Preserve original enabled state for feature-flagged buttons (e.g., PayPal)
		const buttons = allowedSocialServices
			.map( ( service ) => socialButtons.find( ( btn ) => btn.service === service ) )
			.filter( Boolean );

		// Add email button at the end only if not already included in allowedSocialServices
		if ( ! allowedSocialServices.includes( 'email' ) ) {
			const emailButton = socialButtons.find( ( btn ) => btn.service === 'email' );
			if ( emailButton ) {
				buttons.push( emailButton );
			}
		}

		return buttons;
	}

	renderSocialButton( { enabled, button } ) {
		if ( ! enabled ) {
			return null;
		}
		return button;
	}

	render() {
		const { compact, translate, disableTosText, isSocialFirst } = this.props;
		return (
			<Card
				className={ clsx( 'auth-form__social', 'is-signup', {
					'is-social-first': isSocialFirst,
				} ) }
			>
				{ this.state.mcpReturnFailed &&
					! this.props.mcpSignupHidden &&
					this.mcpReturnAttempt === this.props.mcpOAuthAttempt && (
						<McpSignupView attempt={ this.mcpReturnAttempt } />
					) }
				{ ! compact && (
					<p className="auth-form__social-text">{ translate( 'Or create an account using:' ) }</p>
				) }

				<div className="auth-form__social-buttons">
					<div className="auth-form__social-buttons-container">
						{ this.getFilteredSocialButtons().map( this.renderSocialButton ) }
					</div>
					{ ! disableTosText && <SocialToS /> }
				</div>
			</Card>
		);
	}
}

export default connect(
	( state ) => ( {
		currentRoute: getCurrentRoute( state ),
		oauth2Client: getCurrentOAuth2Client( state ),
	} ),
	{ showErrorNotice: errorNotice }
)( localize( SocialSignupForm ) );
