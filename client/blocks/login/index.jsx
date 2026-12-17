import page from '@automattic/calypso-router';
import { browserLocation } from '@automattic/calypso-url';
import { isEmpty } from '@automattic/js-utils';
import clsx from 'clsx';
import emailValidator from 'email-validator';
import { localize } from 'i18n-calypso';
import PropTypes from 'prop-types';
import { Component, Fragment } from 'react';
import { connect } from 'react-redux';
import AsyncLoad from 'calypso/components/async-load';
import Notice from 'calypso/components/notice';
import { getRedirectLoginStartUrl } from 'calypso/components/social-buttons/redirect-login-button';
import { getRedirectUri } from 'calypso/components/social-buttons/utils';
import isAkismetRedirect from 'calypso/lib/akismet/is-akismet-redirect';
import getGravatarOAuth2Flow from 'calypso/lib/get-gravatar-oauth2-flow';
import { getSignupUrl, pathWithLeadingSlash } from 'calypso/lib/login';
import {
	isJetpackCloudOAuth2Client,
	isA4AOAuth2Client,
	isBlazeProOAuth2Client,
	isGravatarFlowOAuth2Client,
	isGravatarOAuth2Client,
} from 'calypso/lib/oauth2-clients';
import isPassportRedirect from 'calypso/lib/passport/is-passport-redirect';
import { login } from 'calypso/lib/paths';
import { isWebAuthnSupported } from 'calypso/lib/webauthn';
import VerifyLoginCode from 'calypso/login/magic-login/verify-login-code';
import GravPoweredLoginBlockHeader from 'calypso/login/wp-login/gravatar/grav-powered-login-block-header';
import { recordTracksEventWithClientId as recordTracksEvent } from 'calypso/state/analytics/actions';
import { sendEmailLogin } from 'calypso/state/auth/actions';
import { redirectToLogout } from 'calypso/state/current-user/actions';
import { getCurrentUser, isUserLoggedIn } from 'calypso/state/current-user/selectors';
import { wasManualRenewalImmediateLoginAttempted } from 'calypso/state/immediate-login/selectors';
import { rebootAfterLogin } from 'calypso/state/login/actions';
import {
	getAuthAccountType,
	getRedirectToOriginal,
	getRedirectToSanitized,
	getLastCheckedUsernameOrEmail,
	getRequestNotice,
	getRequestError,
	getTwoFactorNotificationSent,
	getTwoFactorSupportedAuthTypes,
	isTwoFactorEnabled,
	getSocialAccountIsLinking,
	getSocialAccountLinkService,
} from 'calypso/state/login/selectors';
import { isPasswordlessAccount } from 'calypso/state/login/utils';
import { errorNotice as errorNoticeAction } from 'calypso/state/notices/actions';
import { getCurrentOAuth2Client } from 'calypso/state/oauth2-clients/ui/selectors';
import getCurrentQueryArguments from 'calypso/state/selectors/get-current-query-arguments';
import getCurrentRoute from 'calypso/state/selectors/get-current-route';
import getInitialQueryArguments from 'calypso/state/selectors/get-initial-query-arguments';
import getIsUserAccountEmailUpdateRedirect from 'calypso/state/selectors/get-is-user-account-email-update-redirect';
import getIsWCCOM from 'calypso/state/selectors/get-is-wccom';
import getIsWoo from 'calypso/state/selectors/get-is-woo';
import getMagicLoginPublicToken from 'calypso/state/selectors/get-magic-login-public-token';
import getPartnerSlugFromQuery from 'calypso/state/selectors/get-partner-slug-from-query';
import getWccomFrom from 'calypso/state/selectors/get-wccom-from';
import isFetchingMagicLoginEmail from 'calypso/state/selectors/is-fetching-magic-login-email';
import isMagicLoginEmailRequested from 'calypso/state/selectors/is-magic-login-email-requested';
import isWooJPCFlow from 'calypso/state/selectors/is-woo-jpc-flow';
import ClaudeConnectReturn from './claude-connect-return';
import ContinueAsUser from './continue-as-user';
import ErrorNotice from './error-notice';
import LoginForm from './login-form';
import SignupExistingAccountNotice from './signup-existing-account-notice';
import { getDefaultTwoFactorAuthType } from './two-factor-authentication/get-default-two-factor-auth-type';
import { getClaudeConnectorFallbackRedirect } from './utils/claude-connector';
import { isFocusedSocialLinkingService } from './utils/focused-social-linking';
import {
	awaitClaudeConnectReturn,
	getClaudeConnectReturn,
	isClaudeConnectAwaitingLogin,
} from './utils/pending-claude-connect';
import { shouldUseMagicCode } from './utils/should-use-magic-code';

import './style.scss';

const loadSocialConnectPrompt = () =>
	import(
		/* webpackChunkName: "async-load-calypso-blocks-login-social-connect-prompt" */ './social-connect-prompt'
	);
const loadLostPasswordForm = () =>
	import(
		/* webpackChunkName: "async-load-calypso-blocks-login-lost-password-form" */ './lost-password-form'
	);
const loadTwoFactorContent = () =>
	import(
		/* webpackChunkName: "async-load-calypso-blocks-login-two-factor-authentication-two-factor-content" */ './two-factor-authentication/two-factor-content'
	);

class Login extends Component {
	static propTypes = {
		disableAutoFocus: PropTypes.bool,
		isLinking: PropTypes.bool,
		isFocusedSocialLinking: PropTypes.bool,
		isJetpack: PropTypes.bool.isRequired,
		isFromAkismet: PropTypes.bool,
		isFromPassport: PropTypes.bool,
		isUserAccountEmailUpdateRedirect: PropTypes.bool,
		isFromAutomatticForAgenciesPlugin: PropTypes.bool,
		isManualRenewalImmediateLoginAttempt: PropTypes.bool,
		lostPasswordLink: PropTypes.node,
		isSocialAboveForm: PropTypes.bool,
		linkingSocialService: PropTypes.string,
		oauth2Client: PropTypes.object,
		rebootAfterLogin: PropTypes.func.isRequired,
		requestNotice: PropTypes.object,
		sendEmailLogin: PropTypes.func.isRequired,
		socialConnect: PropTypes.bool,
		socialService: PropTypes.string,
		socialServiceResponse: PropTypes.object,
		twoFactorAuthType: PropTypes.string,
		twoFactorEnabled: PropTypes.bool,
		twoFactorNotificationSent: PropTypes.string,
		twoFactorSupportedAuthTypes: PropTypes.arrayOf( PropTypes.string ),
		userEmail: PropTypes.string,
		onClaudeReturnSettled: PropTypes.func,
		onSocialConnectStart: PropTypes.func,
		onTwoFactorRequested: PropTypes.func,
		signupUrl: PropTypes.string,
		redirectTo: PropTypes.string,
		loginEmailAddress: PropTypes.string,
		action: PropTypes.string,
		isGravPoweredClient: PropTypes.bool,
		isGravPoweredLoginPage: PropTypes.bool,
		emailRequested: PropTypes.bool,
		isSendingEmail: PropTypes.bool,
		isWooJPC: PropTypes.bool,
		isWCCOM: PropTypes.bool,
		isWoo: PropTypes.bool,
		from: PropTypes.string,
	};

	state = {
		isBrowserSupported: isWebAuthnSupported(),
		// Back from connecting Claude to the account that just logged in. Read once, because the
		// stored record goes away before this page does.
		claudeConnectReturn:
			this.props.socialService === 'claude' && this.props.currentUser
				? getClaudeConnectReturn()
				: null,
		isClaudeConnectPending: false,
		isNoAccountView: false,
		isEnteringLoginCode: false,
	};

	static defaultProps = {
		isJetpack: false,
	};

	componentDidMount() {
		if ( isClaudeConnectAwaitingLogin() ) {
			// After mount, because the server-rendered page can't know.
			// eslint-disable-next-line react/no-did-mount-set-state
			this.setState( { isClaudeConnectPending: true } );
		}

		if ( ! this.props.twoFactorEnabled && this.props.twoFactorAuthType ) {
			// Disallow access to the 2FA pages unless the user has 2FA enabled
			page(
				login( {
					isJetpack: this.props.isJetpack,
					locale: this.props.locale,
					currentQuery: this.props.currentQuery,
				} )
			);
		}

		if ( this.props.currentQuery?.error === 'google_one_tap_auth' ) {
			this.props.showErrorNotice(
				this.props.translate(
					'Something went wrong when trying to connect with Google. Please use any of the login options below.'
				)
			);
		}

		window.scrollTo( 0, 0 );
	}

	componentDidUpdate( prevProps ) {
		const hasNotice = this.props.requestNotice !== prevProps.requestNotice;
		const isNewPage = this.props.twoFactorAuthType !== prevProps.twoFactorAuthType;

		if ( isNewPage || hasNotice ) {
			window.scrollTo( 0, 0 );
		}

		// The focused account link screen sends its own code, and a link would leave the app.
		if (
			! prevProps.accountType &&
			! this.props.requestError?.code &&
			isPasswordlessAccount( this.props.accountType ) &&
			! this.props.isFocusedSocialLinking
		) {
			this.sendPasswordlessLogin();
		}

		if (
			this.props.isWooJPC &&
			this.props.requestError?.code === 'unknown_user' &&
			emailValidator.validate( this.props.usernameOrEmail )
		) {
			this.sendMagicLoginLink( {
				createAccount: true,
			} );
		}

		// Passwordless email link sent. The focused account link screen enters its code in place.
		if (
			prevProps.isSendingEmail &&
			this.props.emailRequested &&
			! this.props.isFocusedSocialLinking
		) {
			if ( this.state.isClaudeConnectPending ) {
				// eslint-disable-next-line react/no-did-update-set-state
				this.setState( { isEnteringLoginCode: true } );
			} else {
				this.handleTwoFactorRequested( 'link' );
			}
		}

		const usernameOnlyRequired = this.props.currentQuery?.username_only === 'true';
		if (
			this.props.requestError?.field === 'usernameOrEmail' &&
			this.props.requestError?.code === 'email_login_not_allowed' &&
			! usernameOnlyRequired
		) {
			let urlConfig = {
				locale: this.props.locale,
				twoFactorAuthType: 'link',
				oauth2ClientId: this.props.currentQuery?.client_id,
				redirectTo: this.props.redirectTo,
				usernameOnly: true,
			};

			if ( this.props.isGravPoweredClient ) {
				urlConfig = {
					...urlConfig,
					gravatarFrom:
						isGravatarOAuth2Client( this.props.oauth2Client ) &&
						this.props.currentQuery?.gravatar_from,
					gravatarFlow: isGravatarFlowOAuth2Client( this.props.oauth2Client ),
					emailAddress: this.props.currentQuery?.email_address,
				};
			}

			const magicLoginUrl = login( urlConfig );

			page( magicLoginUrl );
		}
	}

	// A link opens in another tab, which doesn't know that Claude should be connected, so that login
	// gets a code to enter here.
	sendPasswordlessLogin = () => {
		if ( this.state.isClaudeConnectPending ) {
			this.sendLoginCode();
		} else {
			this.props.sendEmailLogin( {} );
		}
	};

	sendLoginCode = ( { isResend = false } = {} ) => {
		this.props.recordTracksEvent( 'calypso_login_social_link_send_code', {
			social_account_type: 'claude',
			origin: 'login-form',
			is_resend: isResend,
		} );
		this.props.sendEmailLogin( { tokenType: 'code' } );
	};

	handleLoginCodeVerified = () => {
		this.props.recordTracksEvent( 'calypso_login_social_link_code_success', {
			social_account_type: 'claude',
			origin: 'login-form',
		} );
		this.handleValidLogin();
	};

	// A fresh login page, which still knows that Claude should be connected.
	handleUseDifferentAccount = ( event ) => {
		event?.preventDefault?.();
		this.props.recordTracksEvent( 'calypso_login_social_link_use_different_account', {
			social_account_type: 'claude',
			origin: 'login-form',
		} );
		browserLocation.assign(
			login( {
				locale: this.props.locale,
				redirectTo: this.props.redirectTo || undefined,
			} )
		);
	};

	handleNoAccountFound = () => this.setState( { isNoAccountView: true } );

	sendMagicLoginLink = ( options = {} ) => {
		this.props.sendEmailLogin( options );
		this.handleTwoFactorRequested( 'link' );
	};

	showContinueAsUser = () => {
		const {
			isJetpack,
			oauth2Client,
			socialConnect,
			twoStepNonce,
			fromSite,
			currentUser,
			twoFactorEnabled,
			loginEmailAddress,
			isWCCOM,
			isBlazePro,
		} = this.props;

		return (
			! twoStepNonce &&
			! socialConnect &&
			// Show the continue as user flow WooCommerce and Blaze Pro but not for other OAuth2 clients
			! ( oauth2Client && ! isWCCOM && ! isBlazePro ) &&
			! isJetpack &&
			! fromSite &&
			! twoFactorEnabled &&
			! loginEmailAddress &&
			currentUser
		);
	};

	handleTwoFactorRequested = ( authType ) => {
		if ( this.props.onTwoFactorRequested ) {
			this.props.onTwoFactorRequested( authType );
		} else if ( this.props.isWCCOM || this.props.isGravPoweredClient ) {
			page(
				login( {
					isJetpack: this.props.isJetpack,
					twoFactorAuthType: authType,
					locale: this.props.locale,
					// Pass oauth2 and redirectTo query params so that we can get the correct signup url for the user
					oauth2ClientId: this.props.oauth2Client?.id,
					redirectTo: this.props.redirectTo,
				} )
			);
		} else {
			page(
				login( {
					isJetpack: this.props.isJetpack,
					twoFactorAuthType: authType,
					locale: this.props.locale,
					from: this.props.currentQuery?.from,
				} )
			);
		}
	};

	handleSocialConnectStart = () => {
		if ( this.props.onSocialConnectStart ) {
			this.props.onSocialConnectStart();
		} else {
			page( login( { socialConnect: true, locale: this.props.locale } ) );
		}
	};

	handleValidLogin = () => {
		if ( this.props.twoFactorEnabled ) {
			this.handleTwoFactorRequested(
				getDefaultTwoFactorAuthType( {
					supportedAuthTypes: this.props.twoFactorSupportedAuthTypes,
					notificationSent: this.props.twoFactorNotificationSent,
					isWebAuthnSupportedByBrowser: this.state.isBrowserSupported,
				} )
			);
		} else if ( this.props.isLinking ) {
			this.handleSocialConnectStart();
		} else {
			this.rebootAfterLogin();
		}
	};

	handleValid2FACode = () => {
		if ( this.props.isLinking ) {
			this.handleSocialConnectStart();
		} else {
			this.rebootAfterLogin();
		}
	};

	handleContinueAsAnotherUser = () => {
		this.props.redirectToLogout( window.location.href );
	};

	rebootAfterLogin = () => {
		let nextUrl;

		if ( isClaudeConnectAwaitingLogin() ) {
			awaitClaudeConnectReturn(
				getClaudeConnectorFallbackRedirect( this.props.redirectToSanitized, 'claude' )
			);
			nextUrl = this.props.claudeStartUrl;
		}

		this.props.rebootAfterLogin(
			{
				social_service_connected: this.props.socialConnect,
			},
			nextUrl
		);
	};

	getSignupLinkComponent = () => {
		const signupUrl = this.getSignupUrl();
		return (
			<a
				href={ signupUrl }
				onClick={ ( event ) => {
					// If the user is already logged in, log them out before sending them to the signup page. Otherwise, they will see the weird logged-in state on the signup page.
					if ( this.props.isLoggedIn ) {
						event.preventDefault();
						this.props.redirectToLogout( signupUrl );
					}

					event.preventDefault();
					window.location.href = signupUrl;
				} }
			/>
		);
	};

	getSignupUrl = () => {
		const {
			currentRoute,
			oauth2Client,
			currentQuery,
			initialQuery,
			pathname,
			locale,
			signupUrl,
			isWCCOM,
			isWooJPC,
		} = this.props;

		if ( signupUrl ) {
			return window.location.origin + pathWithLeadingSlash( signupUrl );
		}

		if ( isWCCOM && isEmpty( currentQuery ) ) {
			// if query is empty, return to the woo start flow
			return 'https://woocommerce.com/start/';
		}

		if ( isWooJPC && isEmpty( currentQuery ) ) {
			return getSignupUrl( initialQuery, currentRoute, oauth2Client, locale, pathname );
		}

		return getSignupUrl( currentQuery, currentRoute, oauth2Client, locale, pathname );
	};

	renderNotice() {
		const { requestNotice } = this.props;

		if ( ! requestNotice ) {
			return null;
		}

		return (
			<Notice status={ requestNotice.status } showDismiss={ false }>
				{ requestNotice.message }
			</Notice>
		);
	}

	isTwoFactorStep() {
		const { twoFactorAuthType, twoFactorEnabled } = this.props;

		return Boolean( twoFactorEnabled && twoFactorAuthType );
	}

	renderContent() {
		const {
			domain,
			isJetpack,
			twoFactorAuthType,
			twoFactorNotificationSent,
			socialConnect,
			socialService,
			socialServiceResponse,
			disableAutoFocus,
			locale,
			userEmail,
			handleUsernameChange,
			signupUrl,
			lostPasswordLink,
			isSocialAboveForm,
			isWCCOM,
			isBlazePro,
			translate,
			action,
			currentQuery,
			isGravPoweredClient,
			isSocialFirst,
			isFromAutomatticForAgenciesPlugin,
			currentUser,
			redirectTo,
			isWooJPC,
			isWoo,
			isUserAccountEmailUpdateRedirect,
		} = this.props;

		const signupLink = this.getSignupLinkComponent();

		if ( socialConnect ) {
			return <AsyncLoad require={ loadSocialConnectPrompt } onSuccess={ this.handleValidLogin } />;
		}

		if ( action === 'lostpassword' ) {
			return (
				<Fragment>
					<div className="login__lost-password-form-wrapper">
						<AsyncLoad
							require={ loadLostPasswordForm }
							redirectToAfterLoginUrl={ this.props.redirectTo }
							oauth2ClientId={ this.props.oauth2Client && this.props.oauth2Client.id }
							locale={ locale }
							isWoo={ isWoo }
							isWooJPC={ isWooJPC }
							from={ currentQuery?.from }
							isJetpack={ isJetpack }
						/>
					</div>
				</Fragment>
			);
		}

		if ( this.isTwoFactorStep() ) {
			return (
				<Fragment>
					<AsyncLoad
						require={ loadTwoFactorContent }
						isBrowserSupported={ this.state.isBrowserSupported }
						isJetpack={ isJetpack }
						isBlazePro={ isBlazePro }
						isGravPoweredClient={ isGravPoweredClient }
						twoFactorAuthType={ twoFactorAuthType }
						twoFactorNotificationSent={ twoFactorNotificationSent }
						handleValid2FACode={ this.handleValid2FACode }
						rebootAfterLogin={ this.rebootAfterLogin }
						switchTwoFactorAuthType={ this.handleTwoFactorRequested }
					/>
					{ isWoo && (
						<div className="login__two-factor-footer">
							<p className="login__two-factor-no-account">
								{ translate( 'Don’t have an account? {{signupLink}}Sign up{{/signupLink}}', {
									components: {
										signupLink,
									},
								} ) }
							</p>
							<p className="login__two-factor-cannot-access-phone">
								{ translate(
									'Can’t access your phone? {{contactUsLink}}Contact us{{/contactUsLink}}',
									{
										components: {
											contactUsLink: (
												<a
													href="https://wordpress.com/help/contact"
													target="_blank"
													rel="noreferrer"
												/>
											),
										},
									}
								) }
							</p>
						</div>
					) }
				</Fragment>
			);
		}

		if ( this.state.claudeConnectReturn ) {
			return (
				<ClaudeConnectReturn
					code={ currentQuery?.code }
					state={ currentQuery?.state }
					redirectTo={ this.state.claudeConnectReturn.redirectTo }
					startUrl={ this.props.claudeStartUrl }
				/>
			);
		}

		if ( this.state.isEnteringLoginCode && this.props.magicLoginPublicToken ) {
			return (
				<div className="login__social-link-confirm is-code-step">
					<VerifyLoginCode
						publicToken={ this.props.magicLoginPublicToken }
						usernameOrEmail={ this.props.usernameOrEmail }
						isNewAccount={ false }
						onResendEmail={ () => this.sendLoginCode( { isResend: true } ) }
						onAuthenticated={ this.handleLoginCodeVerified }
						onUseDifferentAccount={ this.handleUseDifferentAccount }
					/>
				</div>
			);
		}

		if ( this.showContinueAsUser() ) {
			if ( isWCCOM || isBlazePro ) {
				return (
					<div className="login__body login__body--continue-as-user">
						<ContinueAsUser
							currentUser={ currentUser }
							onChangeAccount={ this.handleContinueAsAnotherUser }
							redirectPath={ redirectTo }
							isBlazePro={ isBlazePro }
							isWoo={ isWCCOM }
						/>
					</div>
				);
			}

			// someone is already logged in, offer to proceed to the app without a new login
			return (
				<ContinueAsUser
					currentUser={ currentUser }
					onChangeAccount={ this.handleContinueAsAnotherUser }
					redirectPath={ redirectTo }
				/>
			);
		}

		return (
			<LoginForm
				disableAutoFocus={ disableAutoFocus }
				onSuccess={ this.handleValidLogin }
				socialService={ socialService }
				socialServiceResponse={ socialServiceResponse }
				domain={ domain }
				locale={ locale }
				userEmail={ userEmail }
				handleUsernameChange={ handleUsernameChange }
				signupUrl={ signupUrl }
				lostPasswordLink={ lostPasswordLink }
				isSocialAboveForm={ isSocialAboveForm }
				sendMagicLoginLink={
					this.state.isClaudeConnectPending ? this.sendPasswordlessLogin : this.sendMagicLoginLink
				}
				isFromAkismet={ this.props.isFromAkismet }
				isFromPassport={ this.props.isFromPassport }
				isUserAccountEmailUpdateRedirect={ isUserAccountEmailUpdateRedirect }
				isSendingEmail={ this.props.isSendingEmail }
				isSocialFirst={ isSocialFirst } // TODO just not gravatar
				isClaudeConnectPending={ this.state.isClaudeConnectPending }
				onNoAccountFound={ this.handleNoAccountFound }
				onClaudeReturnSettled={ this.props.onClaudeReturnSettled }
				isJetpack={ isJetpack }
				isFromAutomatticForAgenciesPlugin={ isFromAutomatticForAgenciesPlugin }
				loginButtonText={
					isWooJPC && this.props.initialQuery?.lostpassword_flow === 'true'
						? translate( 'Log in' )
						: null
				}
			/>
		);
	}

	isFocusedSocialLinkingView() {
		const { action, isFocusedSocialLinking, socialConnect } = this.props;

		return Boolean(
			isFocusedSocialLinking && ! socialConnect && ! action && ! this.isTwoFactorStep()
		);
	}

	renderFooter() {
		// The focused account link screen carries its own links, and the footer's lost-password
		// and signup links would leave the app and drop the pending link.
		return (
			! this.showContinueAsUser() &&
			! this.isFocusedSocialLinkingView() &&
			! this.state.claudeConnectReturn &&
			! this.state.isNoAccountView &&
			! this.state.isEnteringLoginCode &&
			this.props.footer
		);
	}

	render() {
		const {
			isFromAkismet,
			isFromPassport,
			isJetpack,
			oauth2Client,
			locale,
			isWCCOM,
			isFromAutomatticForAgenciesPlugin,
			action,
			fromSite,
			isGravPoweredClient,
			isGravPoweredLoginPage,
			isManualRenewalImmediateLoginAttempt,
			linkingSocialService,
			socialConnect,
			twoStepNonce,
			twoFactorAuthType,
		} = this.props;

		return (
			<div
				className={ clsx( 'login', {
					'is-akismet': isFromAkismet,
					'is-jetpack': isJetpack,
					'is-passport': isFromPassport,
					// TODO: Confirm if `is-jetpack-cloud` is needed
					'is-jetpack-cloud': isJetpackCloudOAuth2Client( oauth2Client ),
					'is-automattic-for-agencies-flow': isFromAutomatticForAgenciesPlugin,
					// TODO: Confirm if `is-a4a` is needed
					'is-a4a': isA4AOAuth2Client( oauth2Client ),
				} ) }
			>
				{ isGravPoweredClient && (
					<GravPoweredLoginBlockHeader
						action={ action }
						fromSite={ fromSite }
						isGravPoweredLoginPage={ isGravPoweredLoginPage }
						isManualRenewalImmediateLoginAttempt={ isManualRenewalImmediateLoginAttempt }
						linkingSocialService={ linkingSocialService }
						socialConnect={ socialConnect }
						twoStepNonce={ twoStepNonce }
						twoFactorAuthType={ twoFactorAuthType }
					/>
				) }

				{ /* Grav-powered clients render no OneLoginLayout, which is where every other
				     client gets this. */ }
				{ isGravPoweredClient && <SignupExistingAccountNotice /> }

				{ /* For Woo, we render the ErrrorNotice component in login-form.jsx, which the
				     two-factor step doesn't render. */ }
				{ ( ! isWCCOM || this.isTwoFactorStep() ) && (
					<ErrorNotice locale={ locale } suppressUnknownUserNotice={ this.state.isNoAccountView } />
				) }

				{ this.renderNotice() }

				{ this.renderContent() }

				{ this.renderFooter() }
			</div>
		);
	}
}

export default connect(
	( state ) => ( {
		accountType: getAuthAccountType( state ),
		redirectTo: getRedirectToOriginal( state ),
		redirectToSanitized: getRedirectToSanitized( state ),
		claudeStartUrl: getRedirectLoginStartUrl( 'claude', getRedirectUri( 'claude', state, true ) ),
		magicLoginPublicToken: getMagicLoginPublicToken( state ),
		usernameOrEmail: getLastCheckedUsernameOrEmail( state ),
		currentUser: getCurrentUser( state ),
		requestNotice: getRequestNotice( state ),
		twoFactorEnabled: isTwoFactorEnabled( state ),
		twoFactorNotificationSent: getTwoFactorNotificationSent( state ),
		twoFactorSupportedAuthTypes: getTwoFactorSupportedAuthTypes( state ),
		oauth2Client: getCurrentOAuth2Client( state ),
		isLinking: getSocialAccountIsLinking( state ),
		isFocusedSocialLinking:
			getSocialAccountIsLinking( state ) &&
			isFocusedSocialLinkingService( getSocialAccountLinkService( state ) ),
		isManualRenewalImmediateLoginAttempt: wasManualRenewalImmediateLoginAttempted( state ),
		linkingSocialService: getSocialAccountLinkService( state ),
		partnerSlug: getPartnerSlugFromQuery( state ),
		isFromAkismet: isAkismetRedirect(
			new URLSearchParams( getRedirectToOriginal( state )?.split( '?' )[ 1 ] ).get( 'back' )
		),
		isFromPassport: isPassportRedirect( getRedirectToOriginal( state ) ),
		isUserAccountEmailUpdateRedirect: getIsUserAccountEmailUpdateRedirect( state ),

		isFromAutomatticForAgenciesPlugin:
			'automattic-for-agencies-client' === getCurrentQueryArguments( state )?.from ||
			'automattic-for-agencies-client' ===
				new URLSearchParams( getRedirectToOriginal( state )?.split( '?' )[ 1 ] ).get( 'from' ),
		isWooJPC: isWooJPCFlow( state ),
		isWCCOM: getIsWCCOM( state ),
		isWoo: getIsWoo( state ),
		wccomFrom: getWccomFrom( state ),
		currentQuery: getCurrentQueryArguments( state ),
		initialQuery: getInitialQueryArguments( state ),
		currentRoute: getCurrentRoute( state ),
		loginEmailAddress: getCurrentQueryArguments( state )?.email_address,
		isBlazePro: isBlazeProOAuth2Client( getCurrentOAuth2Client( state ) ),
		requestError: getRequestError( state ),
		isSendingEmail: isFetchingMagicLoginEmail( state ),
		emailRequested: isMagicLoginEmailRequested( state ),
		isLoggedIn: isUserLoggedIn( state ),
		from: getCurrentQueryArguments( state )?.from,
	} ),
	{
		rebootAfterLogin,
		sendEmailLogin,
		redirectToLogout,
		errorNoticeAction,
		recordTracksEvent,
	},
	( stateProps, dispatchProps, ownProps ) => ( {
		...ownProps,
		...stateProps,
		...dispatchProps,
		showErrorNotice: ( text, noticeOptions ) =>
			dispatchProps.errorNoticeAction( text, noticeOptions ),
		sendEmailLogin: ( options = {} ) => {
			return dispatchProps.sendEmailLogin( stateProps.usernameOrEmail, {
				redirectTo: stateProps.redirectTo,
				loginFormFlow: true,
				showGlobalNotices: false,
				...( shouldUseMagicCode( {
					isWooJPC: stateProps.isWooJPC,
					isJetpack: ownProps.isJetpack,
				} ) && { tokenType: 'code' } ),
				source: stateProps.isWooJPC ? 'woo-passwordless-jpc' + '-' + stateProps?.from : '',
				flow:
					( ownProps.isJetpack && 'jetpack' ) ||
					( ownProps.isGravPoweredClient && getGravatarOAuth2Flow( ownProps.oauth2Client ) ) ||
					null,
				...options,
			} );
		},
	} )
)( localize( Login ) );
