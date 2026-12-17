import config from '@automattic/calypso-config';
import page from '@automattic/calypso-router';
import { browserLocation } from '@automattic/calypso-url';
import {
	Card,
	FormInputValidation,
	FormLabel,
	Gridicon,
	ScreenReaderText,
} from '@automattic/components';
import { localizeUrl } from '@automattic/i18n-utils';
import { suggestEmailCorrection } from '@automattic/onboarding';
import { Button, Spinner } from '@wordpress/components';
import { debounce } from '@wordpress/compose';
import { Badge } from '@wordpress/ui';
import clsx from 'clsx';
import cookie from 'cookie';
import emailValidator from 'email-validator';
import { localize } from 'i18n-calypso';
import PropTypes from 'prop-types';
import { Component, Fragment } from 'react';
import { connect } from 'react-redux';
import { FormDivider } from 'calypso/blocks/authentication';
import JetpackConnectSiteOnly from 'calypso/blocks/jetpack-connect-site-only';
import LoginSubmitButton from 'calypso/blocks/login/login-submit-button';
import { withBlackboxProtection } from 'calypso/blocks/login/with-blackbox-protection';
import FormPasswordInput from 'calypso/components/forms/form-password-input';
import FormTextInput from 'calypso/components/forms/form-text-input';
import { getRedirectLoginStartUrl } from 'calypso/components/social-buttons/redirect-login-button';
import { getRedirectUri } from 'calypso/components/social-buttons/utils';
import Notice from 'calypso/dashboard/components/notice';
import { shouldShowSignInWithChatGPT } from 'calypso/dashboard/utils/sign-in-with-chatgpt';
import { getLocaleSlug } from 'calypso/lib/i18n-utils';
import {
	getSignupUrl,
	pathWithLeadingSlash,
	canDoMagicLogin,
	getLoginLinkPageUrl,
} from 'calypso/lib/login';
import {
	isGravatarFlowOAuth2Client,
	isGravatarOAuth2Client,
	isGravPoweredOAuth2Client,
} from 'calypso/lib/oauth2-clients';
import { getPartnerAllowedSocialServices } from 'calypso/lib/partner-branding';
import { login } from 'calypso/lib/paths';
import { createSocialAccountAndRecord } from 'calypso/lib/signup/social-account';
import { addQueryArgs } from 'calypso/lib/url';
import { cancelChatGPTConnector } from 'calypso/login/chatgpt-connector/redirect';
import {
	bindChatGPTConnectorRedirect,
	clearChatGPTConnectorRedirect,
	getChatGPTConnectorRedirect,
	isConnectorRedirect,
} from 'calypso/login/chatgpt-connector/storage';
import WpcomLoginForm from 'calypso/signup/wpcom-login-form';
import { recordTracksEventWithClientId as recordTracksEvent } from 'calypso/state/analytics/actions';
import { sendEmailLogin } from 'calypso/state/auth/actions';
import {
	formUpdate,
	getAuthAccountType,
	loginUser,
	resetAuthAccountType,
	loginSocialUser,
	createSocialUserFailed,
} from 'calypso/state/login/actions';
import { cancelSocialAccountConnectLinking } from 'calypso/state/login/actions/cancel-social-account-connect-linking';
import { resetMagicLoginRequestForm } from 'calypso/state/login/magic-login/actions';
import {
	getAuthAccountType as getAuthAccountTypeSelector,
	getRedirectToOriginal,
	getRequestError,
	getSocialAccountIsLinking,
	getSocialAccountLinkEmail,
	getSocialAccountLinkService,
	isFormDisabled as isFormDisabledSelector,
} from 'calypso/state/login/selectors';
import {
	getErrorFromWPCOMError,
	isPasswordlessAccount,
	isRegularAccount,
} from 'calypso/state/login/utils';
import { getCurrentOAuth2Client } from 'calypso/state/oauth2-clients/ui/selectors';
import getCurrentQueryArguments from 'calypso/state/selectors/get-current-query-arguments';
import getCurrentRoute from 'calypso/state/selectors/get-current-route';
import getInitialQueryArguments from 'calypso/state/selectors/get-initial-query-arguments';
import getIsBlazePro from 'calypso/state/selectors/get-is-blaze-pro';
import getIsWoo from 'calypso/state/selectors/get-is-woo';
import { getParamFromUrlOrOauth2Redirect } from 'calypso/state/selectors/get-param-from-url-or-oauth2-redirect';
import getWccomFrom from 'calypso/state/selectors/get-wccom-from';
import isWooJPCFlow from 'calypso/state/selectors/is-woo-jpc-flow';
import ErrorNotice from './error-notice';
import OneTapAuthLoaderOverlay from './one-tap-auth-loader-overlay';
import SocialLoginForm from './social';
import SocialLinkConfirm from './social-link-confirm';
import SocialNoAccount from './social-no-account';
import {
	clearStoredClaudeConnectorRedirect,
	getClaudeConnectorAutoStartRedirect,
	getStoredClaudeConnectorRedirect,
	isClaudeConnectorAuthorizeUrl,
	isClaudeLoginReturn,
	persistStoredClaudeConnectorRedirect,
	redirectToClaudeConnectorAuthorize,
	resetClaudeConnectorAutoStart,
	startClaudeConnectorAutoStart,
} from './utils/claude-connector';
import {
	getSocialServiceLabel,
	isFocusedSocialLinkingService,
} from './utils/focused-social-linking';
import { isA4AReferralClient } from './utils/is-a4a-referral-for-client';
import {
	clearPendingClaudeConnect,
	startPendingClaudeConnect,
} from './utils/pending-claude-connect';
import { clearPendingSocialLink } from './utils/pending-social-link';
import { shouldUseMagicCode } from './utils/should-use-magic-code';
import {
	clearSocialLinkRedirect,
	getSocialLinkFallbackRedirect,
	rememberLoginRedirect,
	saveSocialLinkRedirect,
} from './utils/social-link-redirect';

import './login-form.scss';

// Logins offered on the focused account link screen as another way to prove ownership.
const SOCIAL_LINK_CONFIRM_SERVICES = [ 'google', 'apple', 'github' ];

export class LoginForm extends Component {
	static propTypes = {
		accountType: PropTypes.string,
		blackbox: PropTypes.shape( {
			isSubmitBlocked: PropTypes.bool.isRequired,
			challenge: PropTypes.node.isRequired,
			getSessionId: PropTypes.func.isRequired,
			reset: PropTypes.func.isRequired,
		} ).isRequired,
		disableAutoFocus: PropTypes.bool,
		sendEmailLogin: PropTypes.func.isRequired,
		formUpdate: PropTypes.func.isRequired,
		getAuthAccountType: PropTypes.func.isRequired,
		hasAccountTypeLoaded: PropTypes.bool.isRequired,
		isFormDisabled: PropTypes.bool,
		loginUser: PropTypes.func.isRequired,
		loginSocialUser: PropTypes.func.isRequired,
		createSocialUserFailed: PropTypes.func.isRequired,
		handleUsernameChange: PropTypes.func,
		oauth2Client: PropTypes.object,
		onSuccess: PropTypes.func.isRequired,
		redirectTo: PropTypes.string,
		requestError: PropTypes.object,
		resetAuthAccountType: PropTypes.func.isRequired,
		socialAccountIsLinking: PropTypes.bool,
		socialAccountLinkEmail: PropTypes.string,
		socialAccountLinkService: PropTypes.string,
		socialService: PropTypes.string,
		socialServiceResponse: PropTypes.object,
		translate: PropTypes.func.isRequired,
		userEmail: PropTypes.string,
		locale: PropTypes.string,
		claudeStartUrl: PropTypes.string,
		currentQuery: PropTypes.object,
		initialQuery: PropTypes.object,
		sendMagicLoginLink: PropTypes.func,
		isSendingEmail: PropTypes.bool,
		cancelSocialAccountConnectLinking: PropTypes.func,
		isJetpack: PropTypes.bool,
		isUserAccountEmailUpdateRedirect: PropTypes.bool,
		loginButtonText: PropTypes.string,
		lostPasswordLink: PropTypes.node,
		isSocialAboveForm: PropTypes.bool,
		isGravatarFixedAccountLogin: PropTypes.bool.isRequired,
		isGravPoweredClient: PropTypes.bool,
		// Whether Claude gets connected to the account this login is for.
		isClaudeConnectPending: PropTypes.bool,
		// Called when the form gives way to the choice between a new and an existing account.
		onNoAccountFound: PropTypes.func,
		// Called when a return from Claude needs the person to do something on this page.
		onClaudeReturnSettled: PropTypes.func,
	};

	state = {
		isFormDisabledWhileLoading: true,
		usernameOrEmail: this.props.socialAccountLinkEmail || this.props.userEmail || '',
		emailSuggestion: '',
		emailSuggestionError: false,
		password: '',
		lastUsedAuthenticationMethod: this.getLastUsedAuthenticationMethod(),
		// A Claude sign-in that matches no account: `{ accessToken, email, redirectTo, isConnector }`.
		claudeNoAccount: null,
		isCreatingClaudeAccount: false,
		claudeCreateError: null,
		// The login for the account just created from it.
		claudeNewAccountLogin: null,
		// Whether a return from Claude ended without a login, so the form has to show.
		isClaudeReturnSettled: false,
		chatGPTSignup: null,
		isCreatingChatGPTAccount: false,
		chatGPTLogin: null,
		// The service whose focused account link the user turned down with "Use a different
		// account", so a login with another account still returns to that service's connector.
		cancelledLinkingService: null,
	};

	isCreatingClaudeAccount = false;
	isCreatingChatGPTAccount = false;

	hasPageShowListener = false;

	componentDidMount() {
		const { disableAutoFocus } = this.props;
		if (
			! config.isEnabled( 'sign-in-with-chatgpt' ) ||
			( ! this.isChatGPTCallback() &&
				! ( this.isFocusedSocialLinking() && this.props.socialAccountLinkService === 'chatgpt' ) &&
				! isConnectorRedirect( this.props.redirectTo ) &&
				! this.isConnectorSwitchCallback() )
		) {
			clearSocialLinkRedirect();
		}

		if ( this.maybeAutoStartClaudeConnector() ) {
			return;
		}

		if ( this.isClaudeReturnPending() ) {
			this.addPageShowListener();
		}

		// A link already under way when the form mounts still needs the account type, which decides
		// whether the focused screen offers a password.
		if ( this.isFocusedSocialLinking() && ! this.props.hasAccountTypeLoaded ) {
			this.props.getAuthAccountType( this.props.socialAccountLinkEmail, this.props.blackbox );
		}

		// eslint-disable-next-line react/no-did-mount-set-state
		this.setState( { isFormDisabledWhileLoading: false }, () => {
			! disableAutoFocus &&
				setTimeout( () => this.usernameOrEmail && this.usernameOrEmail.focus(), 0 );
		} );
		// Remove url param to keep the last used login consistent upon refresh
		const url = new URL( window.location );
		if ( this.props.currentQuery?.username_only ) {
			url.searchParams.delete( 'username_only' );
			window.history.replaceState( {}, document.title, url );
		}

		// Impression event for the password login method. Fires on every mount
		// (not only when last-used=password) so we record an impression for
		// the password method whenever the login form renders, with
		// `badge_view` reflecting whether the "Last used" pill is shown. The
		// social-button variant fires its own impression from
		// <LoginMethodImpression> in social.jsx for each method shown.
		this.recordPasswordMethodImpression();
	}

	componentWillUnmount() {
		if ( this.hasPageShowListener && typeof window !== 'undefined' ) {
			window.removeEventListener( 'pageshow', this.handlePageShow );
			this.hasPageShowListener = false;
		}
	}

	addPageShowListener() {
		if ( ! this.hasPageShowListener && typeof window !== 'undefined' ) {
			window.addEventListener( 'pageshow', this.handlePageShow );
			this.hasPageShowListener = true;
		}
	}

	handlePageShow = ( event ) => {
		if ( event.persisted ) {
			// Claude's code is already spent, so nothing would take the loader away.
			this.settleClaudeReturn();
			resetClaudeConnectorAutoStart();
			this.maybeAutoStartClaudeConnector();
		}
	};

	componentDidUpdate( prevProps, prevState ) {
		const { currentRoute, disableAutoFocus, requestError, handleUsernameChange } = this.props;

		if ( this.maybeAutoStartClaudeConnector() ) {
			return;
		}

		if ( handleUsernameChange && prevState.usernameOrEmail !== this.state.usernameOrEmail ) {
			handleUsernameChange( this.state.usernameOrEmail );
		}

		// Re-fire the password impression with badge_view=true when the
		// "Last used" pill appears mid-session (e.g. social-link flow flips
		// lastUsedAuthenticationMethod to 'password').
		const wasPasswordBadge =
			this.props.isSocialFirst && prevState.lastUsedAuthenticationMethod === 'password';
		const isPasswordBadge =
			this.props.isSocialFirst && this.state.lastUsedAuthenticationMethod === 'password';
		if ( isPasswordBadge && ! wasPasswordBadge ) {
			this.recordPasswordMethodImpression();
		}

		if ( prevProps.requestError || ! requestError ) {
			return;
		}

		if ( requestError.field === 'password' ) {
			! disableAutoFocus && setTimeout( () => this.password && this.password.focus(), 0 );
		}

		if ( requestError.field === 'usernameOrEmail' ) {
			! disableAutoFocus &&
				setTimeout( () => this.usernameOrEmail && this.usernameOrEmail.focus(), 0 );
		}

		// User entered an email address or username that doesn't have a corresponding WPCOM account
		// and sign-up with magic links is enabled.
		if (
			currentRoute &&
			currentRoute.includes( '/log-in/jetpack' ) &&
			requestError.code === 'unknown_user' &&
			! this.props.isWooJPC
		) {
			this.jetpackCreateAccountWithMagicLink();
		}
	}

	// @TODO: Please update https://github.com/Automattic/wp-calypso/issues/58453 if you are refactoring away from UNSAFE_* lifecycle methods!
	UNSAFE_componentWillReceiveProps( nextProps ) {
		const { disableAutoFocus } = this.props;

		if (
			this.props.socialAccountIsLinking !== nextProps.socialAccountIsLinking &&
			nextProps.socialAccountIsLinking
		) {
			this.setState( { usernameOrEmail: nextProps.socialAccountLinkEmail } );
			this.props.getAuthAccountType( nextProps.socialAccountLinkEmail, this.props.blackbox );
		}

		if ( this.props.hasAccountTypeLoaded && ! nextProps.hasAccountTypeLoaded ) {
			this.setState( { password: '' } );

			! disableAutoFocus &&
				setTimeout( () => this.usernameOrEmail && this.usernameOrEmail.focus(), 0 );
		}

		if ( ! this.props.hasAccountTypeLoaded && isRegularAccount( nextProps.accountType ) ) {
			! disableAutoFocus && setTimeout( () => this.password && this.password.focus(), 0 );
		}

		if ( nextProps.requestError ) {
			this.setState( {
				emailSuggestionError: false,
				emailSuggestion: '',
			} );
		}
	}

	debouncedEmailSuggestion = debounce( ( email ) => {
		if ( emailValidator.validate( email ) ) {
			const { newEmail, wasCorrected } = suggestEmailCorrection( email );
			if ( wasCorrected ) {
				this.props.recordTracksEvent( 'calypso_login_email_suggestion_generated', {
					original_email: JSON.stringify( email ),
					suggested_email: JSON.stringify( newEmail ),
				} );
				this.setState( {
					emailSuggestionError: true,
					emailSuggestion: newEmail,
				} );
				return;
			}
		}
	}, 500 );

	onChangeUsernameOrEmailField = ( event ) => {
		const { socialAccountIsLinking } = this.props;

		this.setState( {
			emailSuggestionError: false,
			emailSuggestion: '',
		} );
		this.onChangeField( event );
		this.debouncedEmailSuggestion( event.target.value );

		if ( socialAccountIsLinking ) {
			this.resetLastUsedAuthenticationMethod();
			this.props.cancelSocialAccountConnectLinking();
			this.props.resetAuthAccountType();
		}
	};

	onChangeField = ( event ) => {
		this.props.formUpdate();

		this.setState( {
			[ event.target.name ]: event.target.value,
		} );
	};

	isFocusedSocialLinking() {
		const { socialAccountIsLinking, socialAccountLinkEmail, socialAccountLinkService } = this.props;

		return Boolean(
			socialAccountIsLinking &&
			socialAccountLinkEmail &&
			isFocusedSocialLinkingService( socialAccountLinkService )
		);
	}

	onSubmitSocialLinkPassword = ( event ) => {
		event.preventDefault();

		if ( this.props.blackbox.isSubmitBlocked ) {
			return;
		}

		this.setState( { usernameOrEmail: this.props.socialAccountLinkEmail }, () => this.loginUser() );
	};

	handleSocialLinkCodeVerified = () => {
		const { redirectTo, socialAccountLinkService } = this.props;

		this.props.recordTracksEvent( 'calypso_login_social_link_code_success', {
			social_account_type: socialAccountLinkService,
			origin: 'social-link',
		} );

		// The parent decides what comes next: the second factor when the account has one, then the
		// social connect step, which links the account without asking again.
		this.props.onSuccess( getSocialLinkFallbackRedirect( redirectTo, socialAccountLinkService ) );
	};

	cancelFocusedSocialLinking = () => {
		const { disableAutoFocus, socialAccountLinkService } = this.props;

		this.props.cancelSocialAccountConnectLinking();
		clearPendingSocialLink();
		this.props.resetAuthAccountType();
		this.props.resetMagicLoginRequestForm();

		this.setState(
			{
				usernameOrEmail: '',
				password: '',
				cancelledLinkingService: socialAccountLinkService,
			},
			() => {
				! disableAutoFocus &&
					setTimeout( () => this.usernameOrEmail && this.usernameOrEmail.focus(), 0 );
			}
		);
	};

	renderSocialLinkConfirm() {
		const {
			accountType,
			blackbox,
			isFormDisabled,
			redirectTo,
			requestError,
			socialAccountLinkEmail,
			socialAccountLinkService,
		} = this.props;

		// A magic link would leave the app and drop the pending link, so a wrong password only
		// shows the message; the screen already offers a code instead.
		const passwordError =
			requestError && [ 'password', 'usernameOrEmail' ].includes( requestError.field )
				? requestError.message
				: null;

		return (
			<SocialLinkConfirm
				service={ socialAccountLinkService }
				email={ socialAccountLinkEmail }
				redirectTo={ getSocialLinkFallbackRedirect( redirectTo, socialAccountLinkService ) }
				canUsePassword={ isRegularAccount( accountType ) }
				password={ this.state.password }
				passwordError={ passwordError }
				isPasswordFormDisabled={ !! isFormDisabled }
				isPasswordSubmitBlocked={ blackbox.isSubmitBlocked }
				challenge={ blackbox.challenge }
				onPasswordChange={ this.onChangeField }
				onPasswordSubmit={ this.onSubmitSocialLinkPassword }
				onCodeVerified={ this.handleSocialLinkCodeVerified }
				onUseDifferentAccount={ this.cancelFocusedSocialLinking }
				socialButtons={ this.renderSocialLinkSocialButtons() }
			/>
		);
	}

	/**
	 * The other social logins that can prove ownership of the account, for accounts that can't get
	 * a code or have no password. Never the service being linked, and only those the page allows.
	 */
	renderSocialLinkSocialButtons() {
		const { allowedSocialServices, socialAccountLinkService } = this.props;

		if ( ! config.isEnabled( 'signup/social' ) ) {
			return null;
		}

		const services = SOCIAL_LINK_CONFIRM_SERVICES.filter(
			( service ) =>
				service !== socialAccountLinkService &&
				( ! allowedSocialServices || allowedSocialServices.includes( service ) )
		);

		if ( ! services.length ) {
			return null;
		}

		return (
			<SocialLoginForm
				handleLogin={ this.handleSocialLogin }
				handleSocialError={ this.handleSocialError }
				trackLoginAndRememberRedirect={ this.trackSocialLinkLoginAndRememberRedirect }
				resetLastUsedAuthenticationMethod={ this.resetLastUsedAuthenticationMethod }
				socialServiceResponse={ this.props.socialServiceResponse }
				isSocialFirst
				allowedSocialServices={ services }
				isJetpack={ this.props.isJetpack }
				oauth2Client={ this.props.oauth2Client }
				isWoo={ this.props.isWoo }
				currentRoute={ this.props.currentRoute }
				from={ this.props.currentQuery?.from }
			/>
		);
	}

	/**
	 * Keeps the connector as the place to return to after the other social login. Logins that
	 * leave the page (Apple, GitHub, or Google in redirect mode) find the pending link again in
	 * sessionStorage (see `utils/pending-social-link`), then go through the connect step.
	 */
	trackSocialLinkLoginAndRememberRedirect = ( event, isLastUsedAuthenticationMethod = false ) => {
		this.trackLoginAndRememberRedirect( event, isLastUsedAuthenticationMethod );

		const returnTo = getSocialLinkFallbackRedirect(
			this.props.redirectTo,
			this.props.socialAccountLinkService
		);
		rememberLoginRedirect( returnTo );
	};

	isFullView() {
		const { accountType, hasAccountTypeLoaded, socialAccountIsLinking } = this.props;

		return socialAccountIsLinking || ( hasAccountTypeLoaded && isRegularAccount( accountType ) );
	}

	isPasswordView() {
		const { accountType, hasAccountTypeLoaded, socialAccountIsLinking } = this.props;

		return ! socialAccountIsLinking && hasAccountTypeLoaded && isRegularAccount( accountType );
	}

	isUsernameOrEmailView() {
		const { hasAccountTypeLoaded, socialAccountIsLinking, isSendingEmail, accountType } =
			this.props;

		return (
			isSendingEmail ||
			( ! socialAccountIsLinking && ! hasAccountTypeLoaded ) ||
			isPasswordlessAccount( accountType )
		);
	}

	resetView = ( event ) => {
		event.preventDefault();

		this.props.recordTracksEvent( 'calypso_login_block_login_form_change_username_or_email' );

		this.props.resetAuthAccountType();
	};

	recordPasswordMethodImpression() {
		const isLastUsedPassword =
			this.props.isSocialFirst && this.state.lastUsedAuthenticationMethod === 'password';

		this.props.recordTracksEvent( 'calypso_login_method_impression', {
			path: this.props.currentRoute,
			from: this.props.currentQuery?.from,
			method: 'password',
			badge_view: isLastUsedPassword,
		} );
	}

	loginUser() {
		const { password, usernameOrEmail } = this.state;
		const { onSuccess, domain, socialAccountIsLinking, socialAccountLinkService } = this.props;
		const linkingService = socialAccountIsLinking
			? socialAccountLinkService
			: this.state.cancelledLinkingService;
		const redirectTo = linkingService
			? getSocialLinkFallbackRedirect( this.props.redirectTo, linkingService )
			: this.props.redirectTo;

		const isLastUsedPassword =
			this.props.isSocialFirst && this.state.lastUsedAuthenticationMethod === 'password';

		this.props.recordTracksEvent( 'calypso_login_method_click', {
			path: this.props.currentRoute,
			from: this.props.currentQuery?.from,
			method: 'password',
			badge_view: isLastUsedPassword,
		} );

		this.props.recordTracksEvent( 'calypso_login_block_login_form_submit' );
		this.props
			.loginUser( usernameOrEmail, password, redirectTo, domain, this.props.blackbox )
			.then( ( result ) => {
				if ( result === false ) {
					return;
				}

				this.props.recordTracksEvent( 'calypso_login_block_login_form_success' );
				onSuccess( redirectTo );
			} )
			.catch( ( error ) => {
				this.props.recordTracksEvent( 'calypso_login_block_login_form_failure', {
					error_code: error.code,
					error_message: error.message,
				} );
			} );
	}

	onSubmitForm = ( event ) => {
		event.preventDefault();

		if ( this.props.blackbox.isSubmitBlocked ) {
			return;
		}

		if ( ! this.props.hasAccountTypeLoaded ) {
			// Google Chrome on iOS will autofill without sending events, leading the user
			// to see a filled box but getting an error. We fetch the value directly from
			// the DOM as a workaround.
			const usernameOrEmail = this.usernameOrEmail.value;

			this.props.getAuthAccountType( usernameOrEmail, this.props.blackbox );

			this.setState( {
				usernameOrEmail,
			} );

			if ( this.props.isJetpack ) {
				const isEmailAddress = usernameOrEmail.includes( '@' );

				if ( isEmailAddress && isPasswordlessAccount( this.props.accountType ) ) {
					this.jetpackCreateAccountWithMagicLink();
					return;
				}
			}

			return;
		}

		if ( isPasswordlessAccount( this.props.accountType ) ) {
			this.props.sendMagicLoginLink?.();
		}

		this.loginUser();
	};

	savePasswordRef = ( input ) => {
		this.password = input;
	};

	saveUsernameOrEmailRef = ( input ) => {
		this.usernameOrEmail = input;
	};

	jetpackCreateAccountWithMagicLink() {
		// When a user enters a username or an email address that doesn't have a corresponding
		// WPCOM account, we need to figure out whether the user entered a username or an email
		// address. If the user entered an email address, we can safely attempt to create a WPCOM
		// account for this user with the help of magic links. On the other hand, if the user entered
		// a username, we need to prompt the user specifically for an email address to proceed with
		// the WPCOM account creation with magic links.

		const isEmailAddress = this.state.usernameOrEmail.includes( '@' );
		if ( isEmailAddress ) {
			// With Magic Links, create the user a WPCOM account linked to the entered email address
			this.props.sendEmailLogin( this.state.usernameOrEmail, {
				redirectTo: this.props.redirectTo,
				requestLoginEmailFormFlow: true,
				createAccount: true,
				...( shouldUseMagicCode( { isJetpack: this.props.isJetpack } ) && { tokenType: 'code' } ),
				flow: 'jetpack',
			} );
		}

		// Redirect user to the Magic Link form page
		page(
			addQueryArgs(
				{
					email_address: this.state.usernameOrEmail,
				},
				'/log-in/jetpack/link'
			)
		);
	}

	onWooCommerceSocialSuccess = ( ...args ) => {
		this.recordWooCommerceLoginTracks( 'social' );
		this.props.onSuccess( args );
	};

	recordWooCommerceLoginTracks( method ) {
		const { isWoo, wccomFrom } = this.props;
		if ( isWoo && 'cart' === wccomFrom ) {
			this.props.recordTracksEvent( 'wcadmin_storeprofiler_payment_login', {
				login_method: method,
			} );
		}
	}

	handleWooCommerceSubmit = ( event ) => {
		event.preventDefault();
		document.activeElement.blur();
		if ( ! this.props.hasAccountTypeLoaded ) {
			this.props.getAuthAccountType( this.state.usernameOrEmail, this.props.blackbox );
			return;
		}
		this.recordWooCommerceLoginTracks( 'email' );
		this.loginUser();
	};

	getLoginButtonText = () => {
		const { translate, loginButtonText } = this.props;

		if ( loginButtonText ) {
			return loginButtonText;
		}

		if ( this.isUsernameOrEmailView() ) {
			return translate( 'Continue' );
		}

		return translate( 'Log in' );
	};

	showJetpackConnectSiteOnly = () => {
		// Currently we enforce users to create user connection in order to use Jetpack.
		return false;
	};

	renderChangeUsername() {
		if ( this.props.isGravatarFixedAccountLogin ) {
			return null;
		}

		return (
			<Button
				type="button"
				className="login__form-change-username"
				onClick={ this.resetView }
				variant="link"
				size="compact"
			>
				<Gridicon icon="arrow-left" size={ 18 } />
				{ this.state.usernameOrEmail.includes( '@' )
					? this.props.translate( 'Change email address' )
					: this.props.translate( 'Change username' ) }
			</Button>
		);
	}

	renderUsernameorEmailLabel() {
		if ( this.props.currentQuery?.username_only === 'true' ) {
			return this.props.translate( 'Your username' );
		}

		return (
			// Since the input receives focus on page load, screen reader users don't have any context
			// for what credentials to use. Unlike other users, they won't have seen the informative
			// text above the form. We therefore need to clarity the must use WordPress.com credentials.
			<>
				<ScreenReaderText>
					{ this.props.translate( 'WordPress.com email address or username' ) }
				</ScreenReaderText>
				<span aria-hidden="true">{ this.props.translate( 'Email address or username' ) }</span>
			</>
		);
	}

	renderLostPasswordLink() {
		return (
			<a
				className="login__form-forgot-password"
				href="/"
				onClick={ ( event ) => {
					event.preventDefault();
					this.props.recordTracksEvent( 'calypso_login_reset_password_link_click' );
					page(
						login( {
							redirectTo: this.props.redirectTo,
							locale: this.props.locale,
							action: this.props.isWooJPC ? 'jetpack/lostpassword' : 'lostpassword',
							oauth2ClientId: this.props.oauth2Client && this.props.oauth2Client.id,
							from: this.props.currentQuery?.from,
						} )
					);
				} }
			>
				{ this.props.translate( 'Forgot password?' ) }
			</a>
		);
	}

	recordSignUpLinkClick = () => {
		this.props.recordTracksEvent( 'calypso_login_sign_up_link_click', { origin: 'login-form' } );
	};

	getSignupUrl() {
		const { oauth2Client, currentQuery, currentRoute, pathname, locale } = this.props;

		if ( this.props.signupUrl ) {
			const sanitizedPath = this.props.signupUrl.replace( /\s/g, '' );
			return window.location.origin + pathWithLeadingSlash( sanitizedPath );
		}

		return getSignupUrl( currentQuery, currentRoute, oauth2Client, locale, pathname );
	}

	handleMagicLoginClick = ( origin ) => {
		this.props.recordTracksEvent( 'calypso_login_magic_login_request_click', {
			origin,
		} );
		this.props.resetMagicLoginRequestForm();
	};

	getMagicLoginPageLink() {
		// An emailed link opens in another tab, which doesn't know that Claude should be connected.
		if (
			this.props.isClaudeConnectPending ||
			! canDoMagicLogin( this.props.twoFactorAuthType, this.props.oauth2Client )
		) {
			return null;
		}

		const { query, usernameOrEmail } = this.props;

		return getLoginLinkPageUrl( {
			locale: this.props.locale,
			currentRoute: this.props.currentRoute,
			signupUrl: this.props.currentQuery?.signup_url,
			oauth2ClientId: this.props.oauth2Client?.id,
			emailAddress: usernameOrEmail || query?.email_address || this.state.usernameOrEmail,
			redirectTo: this.props.redirectTo,
			from: this.props.currentQuery?.from,
		} );
	}

	getQrLoginLink() {
		// The QR login page goes straight to its destination, without connecting Claude.
		if (
			this.props.isClaudeConnectPending ||
			! canDoMagicLogin( this.props.twoFactorAuthType, this.props.oauth2Client )
		) {
			return null;
		}

		return getLoginLinkPageUrl( {
			locale: this.props.locale,
			twoFactorAuthType: this.props.isJetpack ? 'jetpack/qr' : 'qr',
			redirectTo: this.props.redirectTo,
			signupUrl: this.props.currentQuery?.signup_url,
		} );
	}

	renderMagicLoginLink() {
		const magicLoginPageLinkWithEmail = this.getMagicLoginPageLink();

		if ( ! magicLoginPageLinkWithEmail ) {
			return null;
		}

		return this.props.translate(
			'{{errorWrapper}}It seems you entered an incorrect password. Want to get a {{magicLoginLink}}login link{{/magicLoginLink}} via email?{{/errorWrapper}}',
			{
				components: {
					magicLoginLink: (
						<a
							href={ magicLoginPageLinkWithEmail }
							onClick={ () => this.handleMagicLoginClick( 'login-form' ) }
						/>
					),
					errorWrapper: <p className="login-form__validation-error-wrapper"></p>,
				},
			}
		);
	}

	renderPasswordValidationError() {
		return this.renderMagicLoginLink() ?? this.props.requestError.message;
	}

	handleAcceptEmailSuggestion() {
		this.props.recordTracksEvent( 'calypso_login_email_suggestion_confirmation', {
			original_email: JSON.stringify( this.state.usernameOrEmail ),
			suggested_email: JSON.stringify( this.state.emailSuggestion ),
		} );
		this.setState( {
			usernameOrEmail: this.state.emailSuggestion,
			emailSuggestion: '',
			emailSuggestionError: false,
		} );
	}

	getClaudeConnectorAutoStartRedirect() {
		if ( this.state.claudeNoAccount || this.state.claudeNewAccountLogin ) {
			return null;
		}

		return getClaudeConnectorAutoStartRedirect( this.props );
	}

	isClaudeReturnPending() {
		const { claudeNoAccount, claudeNewAccountLogin, isClaudeReturnSettled } = this.state;

		return (
			! claudeNoAccount &&
			! claudeNewAccountLogin &&
			! isClaudeReturnSettled &&
			isClaudeLoginReturn( this.props )
		);
	}

	settleClaudeReturn() {
		if ( ! this.isClaudeReturnPending() ) {
			return;
		}

		this.setState( { isClaudeReturnSettled: true }, () => {
			! this.props.disableAutoFocus &&
				setTimeout( () => this.usernameOrEmail && this.usernameOrEmail.focus(), 0 );
		} );
		this.props.onClaudeReturnSettled?.();
	}

	maybeAutoStartClaudeConnector() {
		const connectorRedirectTo = this.getClaudeConnectorAutoStartRedirect();
		if ( ! connectorRedirectTo ) {
			return false;
		}

		if ( startClaudeConnectorAutoStart( connectorRedirectTo, this.props.claudeStartUrl ) ) {
			this.addPageShowListener();
		}
		return true;
	}

	/** A return from the other provider chosen on the ChatGPT connector's login page. */
	isConnectorSwitchCallback() {
		const { socialService } = this.props;
		return (
			!! socialService &&
			socialService !== 'chatgpt' &&
			!! getChatGPTConnectorRedirect( socialService )
		);
	}

	isChatGPTCallback() {
		// SocialLoginButton selects the provider from the initial query, even after a route change.
		const requestService = this.props.initialQuery?.service;
		if ( requestService && requestService !== 'chatgpt' ) {
			return false;
		}

		return (
			this.props.socialService === 'chatgpt' ||
			this.props.currentRoute?.startsWith( '/log-in/chatgpt/callback' )
		);
	}

	handleSocialError = () => {
		if ( this.isChatGPTCallback() ) {
			if ( ! getChatGPTConnectorRedirect() ) {
				return false;
			}
			if ( this.props.currentQuery?.error === 'access_denied' ) {
				return cancelChatGPTConnector();
			}
			// An exchange error can be retried. Only provider cancellation declines the request.
			this.props.createSocialUserFailed(
				{ service: 'chatgpt' },
				{
					code: 'sign_in_failed',
					message: this.props.translate(
						'We couldn’t complete sign-in. Please try again from ChatGPT.'
					),
				},
				'login'
			);
			return true;
		}
		if (
			! config.isEnabled( 'sign-in-with-claude' ) ||
			this.props.currentRoute?.startsWith( '/log-in/chatgpt/' )
		) {
			return false;
		}

		if ( redirectToClaudeConnectorAuthorize( getStoredClaudeConnectorRedirect() ) ) {
			return true;
		}

		this.settleClaudeReturn();
		return false;
	};

	handleChatGPTSignupContinue = async () => {
		const { chatGPTSignup } = this.state;
		if ( ! chatGPTSignup || this.isCreatingChatGPTAccount ) {
			return;
		}

		this.isCreatingChatGPTAccount = true;
		this.setState( { isCreatingChatGPTAccount: true } );

		const { accessToken, redirectTo } = chatGPTSignup;

		try {
			const { username, bearerToken } = await createSocialAccountAndRecord( {
				service: 'chatgpt',
				access_token: accessToken,
				signup_flow_name: 'account',
				locale: this.props.locale || getLocaleSlug() || config( 'i18n_default_locale_slug' ),
			} );

			if ( ! username || ! bearerToken ) {
				throw new Error( 'Missing login credentials' );
			}

			clearSocialLinkRedirect();
			this.setState( {
				chatGPTSignup: null,
				isCreatingChatGPTAccount: false,
				chatGPTLogin: {
					username,
					bearerToken,
					redirectTo: redirectTo || window.location.origin + '/',
				},
			} );
		} catch ( error ) {
			clearSocialLinkRedirect();
			this.isCreatingChatGPTAccount = false;
			this.setState( { chatGPTSignup: null, isCreatingChatGPTAccount: false } );
			this.recordSocialLoginEvent( 'calypso_login_social_signup_failure', 'chatgpt', {
				error_code: error?.code ?? error?.error ?? 'unknown',
			} );
			this.props.createSocialUserFailed(
				{ service: 'chatgpt' },
				{
					code: 'sign_in_failed',
					message: this.props.translate(
						'Something went wrong when trying to connect with %(service)s. Please try again.',
						{ args: { service: 'ChatGPT' } }
					),
				},
				'login'
			);
		}
	};

	handleCreateClaudeAccount = async () => {
		const { claudeNoAccount } = this.state;
		if ( ! claudeNoAccount || this.isCreatingClaudeAccount ) {
			return;
		}

		this.isCreatingClaudeAccount = true;
		this.setState( { isCreatingClaudeAccount: true, claudeCreateError: null } );

		const { accessToken, redirectTo, isConnector } = claudeNoAccount;

		try {
			const { username, bearerToken } = await createSocialAccountAndRecord( {
				service: 'claude',
				access_token: accessToken,
				signup_flow_name: 'account',
				locale: this.props.locale || getLocaleSlug() || config( 'i18n_default_locale_slug' ),
			} );

			if ( ! username || ! bearerToken ) {
				throw new Error( 'Missing login credentials' );
			}

			clearStoredClaudeConnectorRedirect();
			this.setState( {
				claudeNoAccount: null,
				isCreatingClaudeAccount: false,
				claudeNewAccountLogin: {
					username,
					bearerToken,
					// wp-login.php may be on another host, so a path has to name this one.
					redirectTo: new URL( redirectTo || '/home', window.location.origin ).href,
				},
			} );
		} catch ( error ) {
			this.isCreatingClaudeAccount = false;

			if ( isConnector ) {
				this.setState( { claudeNoAccount: null, isCreatingClaudeAccount: false } );
				redirectToClaudeConnectorAuthorize( redirectTo );
				return;
			}

			this.setState( {
				isCreatingClaudeAccount: false,
				claudeCreateError:
					getErrorFromWPCOMError( error )?.message ||
					this.props.translate( 'We couldn’t create your account. Please try again.' ),
			} );
		}
	};

	/**
	 * Logs in on a fresh login page. This page's URL still holds Claude's one-time code, which the
	 * login form would try to use again.
	 */
	handleHasAccountForClaude = () => {
		startPendingClaudeConnect();
		browserLocation.assign(
			login( {
				locale: this.props.locale,
				redirectTo: this.state.claudeNoAccount.redirectTo || undefined,
			} )
		);
	};

	handleSocialLogin = ( result ) => {
		let redirectTo = this.props.redirectTo;
		const isClaudeConnector =
			result.service === 'claude' && config.isEnabled( 'sign-in-with-claude' );
		let connectorRedirectTo = null;
		let isSignup = false;

		// load persisted redirect_to url from session storage, needed for redirect_to to work with google redirect flow
		if ( typeof window !== 'undefined' ) {
			const hasSignupRedirect = Boolean( window.sessionStorage?.getItem( 'signup_redirect_to' ) );
			isSignup = hasSignupRedirect;

			if ( isClaudeConnector ) {
				if ( hasSignupRedirect ) {
					clearStoredClaudeConnectorRedirect();
				} else {
					connectorRedirectTo = persistStoredClaudeConnectorRedirect();
				}
			}

			if ( ! redirectTo && result.service !== 'chatgpt' ) {
				redirectTo = getChatGPTConnectorRedirect( result.service );
				if ( redirectTo ) {
					clearChatGPTConnectorRedirect();
				}
			}

			if ( ! redirectTo ) {
				redirectTo = window.sessionStorage?.getItem( 'login_redirect_to' ) || connectorRedirectTo;
			}

			// Another social login proving ownership for a pending focused link returns to its
			// connector, through the connect step.
			if ( ! redirectTo && this.isFocusedSocialLinking() ) {
				redirectTo = getSocialLinkFallbackRedirect( null, this.props.socialAccountLinkService );
			}

			window.sessionStorage?.removeItem( 'login_redirect_to' );
		}

		const isChatGPT = result.service === 'chatgpt' && config.isEnabled( 'sign-in-with-chatgpt' );

		if ( ! redirectTo && isChatGPT ) {
			redirectTo = getSocialLinkFallbackRedirect( null, 'chatgpt' );
		}

		this.props.loginSocialUser( result, redirectTo ).then(
			() => {
				if ( connectorRedirectTo ) {
					clearStoredClaudeConnectorRedirect();
				}
				if ( isChatGPT ) {
					clearSocialLinkRedirect();
				}
				this.recordSocialLoginEvent( 'calypso_login_social_login_success', result.service );
				this.props.onSuccess();
			},
			( error ) => {
				if ( error.code === 'unknown_user' && isClaudeConnector && ! isSignup ) {
					this.resetLastUsedAuthenticationMethod();
					this.setState( {
						claudeNoAccount: {
							accessToken: result.access_token,
							email: error.email,
							redirectTo: connectorRedirectTo || redirectTo,
							isConnector: Boolean( connectorRedirectTo ),
						},
					} );
					this.props.onNoAccountFound?.();
					this.props.onClaudeReturnSettled?.();
					return;
				}

				// A new ChatGPT identity signs up only on an explicit Continue. The grant stays in memory.
				if ( error.code === 'unknown_user' && isChatGPT ) {
					this.resetLastUsedAuthenticationMethod();
					this.setState( {
						chatGPTSignup: { accessToken: result.access_token, redirectTo },
					} );
					return;
				}

				if ( error.code === 'user_exists' || error.code === 'unknown_user' ) {
					this.resetLastUsedAuthenticationMethod();
					this.props.createSocialUserFailed( result, error, 'login' );
					if ( error.code === 'user_exists' && isChatGPT ) {
						saveSocialLinkRedirect( result.service, redirectTo );
					}
					this.settleClaudeReturn();
					return;
				}

				if ( isChatGPT ) {
					clearSocialLinkRedirect();
				}

				this.recordSocialLoginEvent( 'calypso_login_social_login_failure', result.service, {
					error_code: error.code,
					...( result.service !== 'chatgpt' && { error_message: error.message } ),
				} );

				if ( ! redirectToClaudeConnectorAuthorize( connectorRedirectTo ) ) {
					this.settleClaudeReturn();
				}
			}
		);
	};

	trackLoginAndRememberRedirect = ( event, isLastUsedAuthenticationMethod = false ) => {
		const service = event.currentTarget.getAttribute( 'data-social-service' );

		// Legacy click event. Kept firing as the funnel #61428 bridge: it
		// carries the only signal the pre-badge UI also recorded, so it's the
		// before/after comparison anchor for social methods.
		this.recordSocialLoginEvent( 'calypso_login_social_button_click', service, {
			is_last_used_authentication_method: isLastUsedAuthenticationMethod,
		} );

		// Standardized click event used across every login method.
		this.props.recordTracksEvent( 'calypso_login_method_click', {
			path: this.props.currentRoute,
			from: this.props.currentQuery?.from,
			method: service,
			badge_view: isLastUsedAuthenticationMethod,
		} );

		rememberLoginRedirect( this.props.redirectTo );

		// A new login drops the destination of an abandoned ChatGPT link. Proving ownership for the
		// pending link (e.g. "Or confirm with GitHub") keeps it.
		const isOwnCallback =
			service === 'chatgpt' ? this.isChatGPTCallback() : service === this.props.socialService;
		const continuingConnector =
			bindChatGPTConnectorRedirect( service, this.props.redirectTo ) ||
			( isOwnCallback && getChatGPTConnectorRedirect( service ) );
		if ( ! this.isFocusedSocialLinking() && ! continuingConnector ) {
			clearSocialLinkRedirect();
		}

		// Only a WPCC signup returns through the login callback, so a login click makes any stored signup target stale.
		if ( [ 'claude', 'chatgpt' ].includes( service ) && typeof window !== 'undefined' ) {
			if ( service === 'claude' ) {
				clearPendingClaudeConnect();
			}
			window.sessionStorage?.removeItem( 'signup_redirect_to' );
			if ( service === 'chatgpt' || ! isClaudeConnectorAuthorizeUrl( this.props.redirectTo ) ) {
				clearStoredClaudeConnectorRedirect();
			}
		}
	};

	recordSocialLoginEvent = ( eventName, service, params ) =>
		this.props.recordTracksEvent( eventName, {
			social_account_type: service,
			...params,
		} );

	getLastUsedAuthenticationMethod() {
		if ( typeof document !== 'undefined' && this.props.currentQuery?.username_only !== 'true' ) {
			// Dev-only override: ?last_used=<method> for testing where the
			// cookie can't be set naturally (e.g. Calypso Live, OAuth fails).
			if ( config( 'env_id' ) !== 'production' && this.props.currentQuery?.last_used ) {
				return this.props.currentQuery.last_used;
			}
			const cookies = cookie.parse( document.cookie );
			return cookies.last_used_authentication_method ?? '';
		}

		return '';
	}

	resetLastUsedAuthenticationMethod = () => {
		this.setState( { lastUsedAuthenticationMethod: 'password' } );
	};

	renderTerms() {
		return this.props.translate(
			// To make any changes to this copy please speak to the legal team
			'By continuing with any of the options below, ' +
				'you agree to our {{tosLink}}Terms of Service{{/tosLink}} and' +
				' have read our {{privacyLink}}Privacy Policy{{/privacyLink}}.',
			{
				components: {
					tosLink: (
						<a
							href={ localizeUrl( 'https://automattic.com/tos/' ) }
							target="_blank"
							rel="noopener noreferrer"
						/>
					),
					privacyLink: (
						<a
							href={ localizeUrl( 'https://automattic.com/privacy/' ) }
							target="_blank"
							rel="noopener noreferrer"
						/>
					),
				},
			}
		);
	}

	renderLoginCard() {
		const {
			requestError,
			socialAccountIsLinking: linkingSocialUser,
			isWoo,
			isSendingEmail,
			isGravPoweredClient,
			isGravatarFixedAccountLogin,
			isSocialFirst,
			isUserAccountEmailUpdateRedirect,
			lostPasswordLink,
			isSocialAboveForm,
		} = this.props;

		const isLastUsedPassword =
			isSocialFirst && this.state.lastUsedAuthenticationMethod === 'password';

		const isFormDisabled = this.state.isFormDisabledWhileLoading || this.props.isFormDisabled;
		const isEmailOrUsernameInputDisabled =
			isFormDisabled || this.isPasswordView() || isGravatarFixedAccountLogin;
		const isSubmitButtonDisabled = isFormDisabled || this.props.blackbox.isSubmitBlocked;
		const isPasswordHidden = this.isUsernameOrEmailView();
		const signupUrl = this.getSignupUrl();
		const shouldRenderForgotPasswordLink = ! isPasswordHidden && isWoo;

		const signUpUrlWithEmail = addQueryArgs(
			{
				user_email: this.state.usernameOrEmail,
			},
			signupUrl
		);

		const renderUserAccountEmailUpdateNotice = () => {
			return (
				<Notice variant="info">
					{ this.props.translate(
						'Please log in using the original email address for your account, not the updated email address you are verifying.'
					) }
				</Notice>
			);
		};

		const renderSocialLinkingNotice = () => {
			return (
				<Notice variant="info">
					{ this.props.translate(
						'There’s already a WordPress.com account for "%(email)s" that isn’t connected to %(service)s yet. ' +
							'Log in to it and you’ll be able to connect your %(service)s account.',
						{
							args: {
								email: this.props.socialAccountLinkEmail,
								service: getSocialServiceLabel( this.props.socialAccountLinkService ),
							},
						}
					) }
				</Notice>
			);
		};

		const usernameLabel = (
			<FormLabel
				htmlFor="usernameOrEmail"
				hasCoreStylesNoCaps
				className={ clsx( {
					'has-last-used-badge': isLastUsedPassword,
				} ) }
			>
				{ this.renderUsernameorEmailLabel() }
				{ isLastUsedPassword && (
					<Badge intent="informational" className="login__form-last-used-badge">
						{ this.props.translate( 'Last used' ) }
					</Badge>
				) }
			</FormLabel>
		);

		return (
			<Card className="login__form">
				{ isWoo && <ErrorNotice /> }

				<div className="login__form-userdata">
					{ linkingSocialUser && renderSocialLinkingNotice() }
					{ isUserAccountEmailUpdateRedirect && renderUserAccountEmailUpdateNotice() }

					{ this.isPasswordView() && this.renderChangeUsername() }

					{ isSocialAboveForm && lostPasswordLink ? (
						<div className="login__form-username-label-row">
							{ usernameLabel }
							{ lostPasswordLink }
						</div>
					) : (
						usernameLabel
					) }

					<FormTextInput
						autoCapitalize="off"
						autoCorrect="off"
						spellCheck="false"
						autoComplete="username"
						className={ clsx( {
							'is-error': requestError && requestError.field === 'usernameOrEmail',
						} ) }
						onChange={ this.onChangeUsernameOrEmailField }
						id="usernameOrEmail"
						name="usernameOrEmail"
						inputRef={ this.saveUsernameOrEmailRef }
						value={ this.state.usernameOrEmail }
						disabled={ isEmailOrUsernameInputDisabled }
						hasCoreStyles
					/>

					{ requestError && requestError.field === 'usernameOrEmail' && (
						<FormInputValidation isError text={ requestError.message }>
							{ requestError.code === 'unknown_user' &&
								this.props.translate(
									' Would you like to {{newAccountLink}}create a new account{{/newAccountLink}}?',
									{
										components: {
											newAccountLink: (
												<a
													onClick={ ( e ) => {
														e.preventDefault();
														window.location.href = signUpUrlWithEmail;
													} }
													href={ signUpUrlWithEmail }
												/>
											),
										},
									}
								) }
						</FormInputValidation>
					) }

					{ ! requestError && this.state.emailSuggestionError && (
						<FormInputValidation
							isError
							text={ this.props.translate(
								'User does not exist. Did you mean {{suggestedEmail/}}, or would you like to {{newAccountLink}}create a new account{{/newAccountLink}}?',
								{
									components: {
										newAccountLink: (
											<a
												href={ addQueryArgs(
													{
														user_email: this.state.usernameOrEmail,
													},
													signupUrl
												) }
											/>
										),
										suggestedEmail: (
											<span
												className="login__form-suggested-email"
												onKeyDown={ ( e ) => {
													if ( e.key === 'Enter' ) {
														this.handleAcceptEmailSuggestion();
													}
												} }
												onClick={ () => {
													this.handleAcceptEmailSuggestion();
												} }
												role="button"
												tabIndex="0"
											>
												{ this.state.emailSuggestion }
											</span>
										),
									},
								}
							) }
						/>
					) }

					<div
						className={ clsx( 'login__form-password', {
							'is-hidden': isPasswordHidden,
						} ) }
						aria-hidden={ isPasswordHidden }
					>
						{ /* Only while the password is shown: `is-hidden` keeps the block in the DOM,
						   and a link there would still take focus. */ }
						{ lostPasswordLink && ! isPasswordHidden && ! isSocialAboveForm ? (
							<div className="login__form-password-label-row">
								<FormLabel htmlFor="password" hasCoreStylesNoCaps>
									{ this.props.translate( 'Password' ) }
								</FormLabel>
								{ lostPasswordLink }
							</div>
						) : (
							<FormLabel htmlFor="password" hasCoreStylesNoCaps>
								{ this.props.translate( 'Password' ) }
							</FormLabel>
						) }

						<FormPasswordInput
							autoCapitalize="off"
							autoComplete="current-password"
							className={ clsx( {
								'is-error': requestError && requestError.field === 'password',
							} ) }
							onChange={ this.onChangeField }
							id="password"
							name="password"
							ref={ this.savePasswordRef }
							value={ this.state.password }
							disabled={ isFormDisabled }
							tabIndex={ isPasswordHidden ? -1 : undefined /* not tabbable when hidden */ }
							hasCoreStyles
							isHidden={ isPasswordHidden }
						/>

						{ requestError && requestError.field === 'password' && (
							<FormInputValidation isError text={ this.renderPasswordValidationError() } />
						) }
					</div>
				</div>

				{ isGravPoweredClient && <p className="login__form-terms">{ this.renderTerms() }</p> }

				{ shouldRenderForgotPasswordLink && this.renderLostPasswordLink() }

				{ this.props.blackbox.challenge }

				<div className="login__form-action">
					<LoginSubmitButton
						isWoo={ isWoo }
						isSendingEmail={ isSendingEmail }
						isDisabled={ isSubmitButtonDisabled }
						buttonText={ this.getLoginButtonText() }
					/>
				</div>
			</Card>
		);
	}

	renderLoginOptions() {
		const {
			oauth2Client,
			currentQuery,
			isWooJPC,
			isSocialFirst,
			isJetpack,
			isGravatarFixedAccountLogin,
		} = this.props;

		const { lastUsedAuthenticationMethod } = this.state;

		const isCoreProfilerLostPasswordFlow = isWooJPC && currentQuery.lostpassword_flow;
		const isFromAutomatticForAgenciesReferralClient = isA4AReferralClient(
			currentQuery,
			oauth2Client
		);

		const showLastUsedAuthenticationMethod = lastUsedAuthenticationMethod && isSocialFirst;

		const shouldShowSocialLoginForm =
			config.isEnabled( 'signup/social' ) &&
			! isFromAutomatticForAgenciesReferralClient &&
			! isCoreProfilerLostPasswordFlow &&
			! isGravatarFixedAccountLogin;

		const socialLoginForm = shouldShowSocialLoginForm && (
			<SocialLoginForm
				lastUsedAuthenticationMethod={
					showLastUsedAuthenticationMethod ? this.state.lastUsedAuthenticationMethod : ''
				}
				handleLogin={ this.handleSocialLogin }
				handleSocialError={ this.handleSocialError }
				trackLoginAndRememberRedirect={ this.trackLoginAndRememberRedirect }
				resetLastUsedAuthenticationMethod={ this.resetLastUsedAuthenticationMethod }
				socialServiceResponse={ this.props.socialServiceResponse }
				isSocialFirst={ isSocialFirst }
				magicLoginLink={ ! isWooJPC ? this.getMagicLoginPageLink() : null }
				qrLoginLink={ this.props.isSocialAboveForm ? null : this.getQrLoginLink() }
				isJetpack={ isJetpack }
				allowedSocialServices={ this.props.allowedSocialServices }
				oauth2Client={ this.props.oauth2Client }
				isWoo={ this.props.isWoo }
				currentRoute={ this.props.currentRoute }
				from={ this.props.currentQuery?.from }
				showClaude={ config.isEnabled( 'sign-in-with-claude' ) }
				showChatGPT={
					shouldShowSignInWithChatGPT( this.props.currentQuery, this.props.initialQuery ) ||
					( config.isEnabled( 'sign-in-with-chatgpt' ) &&
						isConnectorRedirect( this.props.redirectTo ) )
				}
			/>
		);

		if ( this.props.isSocialAboveForm && socialLoginForm ) {
			return (
				<>
					{ socialLoginForm }
					<FormDivider />
					{ this.renderLoginCard() }
				</>
			);
		}

		return (
			<>
				{ this.renderLoginCard() }

				{ socialLoginForm && (
					<Fragment>
						<FormDivider />
						{ socialLoginForm }
					</Fragment>
				) }
			</>
		);
	}

	renderClaudeLoader() {
		return (
			<div className="login__claude-connector-loader" role="status" aria-live="polite">
				<Spinner />
				<ScreenReaderText>{ this.props.translate( 'Loading…' ) }</ScreenReaderText>
			</div>
		);
	}

	render() {
		const {
			currentQuery,
			isWoo,
			isBlazePro,
			isSocialFirst,
			isOneTapAuth,
			socialAccountIsLinking: linkingSocialUser,
		} = this.props;
		const { claudeNewAccountLogin, claudeNoAccount, claudeCreateError, isCreatingClaudeAccount } =
			this.state;
		const { chatGPTLogin, chatGPTSignup, isCreatingChatGPTAccount } = this.state;

		if ( chatGPTLogin ) {
			return (
				<WpcomLoginForm
					authorization={ `Bearer ${ chatGPTLogin.bearerToken }` }
					log={ chatGPTLogin.username }
					redirectTo={ chatGPTLogin.redirectTo }
				/>
			);
		}

		if ( chatGPTSignup ) {
			return (
				<Card className="login__form login__chatgpt-signup">
					<p className="login__form-terms">{ this.renderTerms() }</p>
					<div className="login__form-action">
						<Button
							type="button"
							variant="primary"
							disabled={ isCreatingChatGPTAccount }
							isBusy={ isCreatingChatGPTAccount }
							onClick={ this.handleChatGPTSignupContinue }
							__next40pxDefaultSize
						>
							{ this.props.translate( 'Continue' ) }
						</Button>
					</div>
				</Card>
			);
		}

		if ( claudeNewAccountLogin ) {
			return (
				<WpcomLoginForm
					authorization={ `Bearer ${ claudeNewAccountLogin.bearerToken }` }
					log={ claudeNewAccountLogin.username }
					redirectTo={ claudeNewAccountLogin.redirectTo }
				/>
			);
		}

		if ( claudeNoAccount ) {
			return (
				<SocialNoAccount
					service="claude"
					email={ claudeNoAccount.email }
					isCreatingAccount={ isCreatingClaudeAccount }
					createError={ claudeCreateError }
					onCreateAccount={ this.handleCreateClaudeAccount }
					onHasAccount={ this.handleHasAccountForClaude }
				/>
			);
		}

		if ( this.getClaudeConnectorAutoStartRedirect() ) {
			return this.renderClaudeLoader();
		}

		if ( this.isFocusedSocialLinking() ) {
			return this.renderSocialLinkConfirm();
		}

		const isClaudeReturnPending = this.isClaudeReturnPending();

		return (
			<>
				{ isOneTapAuth && ! linkingSocialUser && <OneTapAuthLoaderOverlay /> }
				{ isClaudeReturnPending && this.renderClaudeLoader() }
				{ /* Hidden rather than left out: its Claude button exchanges the returned code when it
				     mounts, and the code works once. */ }
				<form
					hidden={ isClaudeReturnPending }
					className={ clsx( {
						'is-social-first': isSocialFirst,
						'is-woo-passwordless': isWoo,
						'is-blaze-pro': isBlazePro,
					} ) }
					onSubmit={ this.onSubmitForm }
					method="post"
				>
					{ this.renderLoginOptions() }

					{ this.showJetpackConnectSiteOnly() && (
						<JetpackConnectSiteOnly
							homeUrl={ currentQuery?.site }
							redirectAfterAuth={ currentQuery?.redirect_after_auth }
							source="login"
						/>
					) }
				</form>
			</>
		);
	}
}

export default connect(
	( state, props ) => {
		const accountType = getAuthAccountTypeSelector( state );
		const oauth2Client = getCurrentOAuth2Client( state );
		const currentQuery = getCurrentQueryArguments( state );
		const initialQuery = getInitialQueryArguments( state );

		const isFromGravatar3rdPartyApp =
			isGravatarOAuth2Client( oauth2Client ) && currentQuery?.gravatar_from === '3rd-party';
		const isFromGravatarQuickEditor =
			isGravatarOAuth2Client( oauth2Client ) && currentQuery?.gravatar_from === 'quick-editor';
		const isGravatarFlowWithEmail = !! (
			isGravatarFlowOAuth2Client( oauth2Client ) && currentQuery?.email_address
		);

		return {
			accountType,
			currentRoute: getCurrentRoute( state ),
			hasAccountTypeLoaded: accountType !== null,
			isFormDisabled: isFormDisabledSelector( state ),
			oauth2Client,
			allowedSocialServices: getPartnerAllowedSocialServices( oauth2Client ),
			isWooJPC: isWooJPCFlow( state ),
			isWoo: getIsWoo( state ),
			redirectTo: getRedirectToOriginal( state ),
			requestError: getRequestError( state ),
			socialAccountIsLinking: getSocialAccountIsLinking( state ),
			socialAccountLinkEmail: getSocialAccountLinkEmail( state ),
			socialAccountLinkService: getSocialAccountLinkService( state ),
			userEmail:
				props.userEmail ||
				initialQuery?.email_address ||
				getParamFromUrlOrOauth2Redirect( state, 'email_address' ),
			wccomFrom: getWccomFrom( state ),
			claudeStartUrl: config.isEnabled( 'sign-in-with-claude' )
				? getRedirectLoginStartUrl( 'claude', getRedirectUri( 'claude', state, true ) )
				: null,
			currentQuery,
			initialQuery,
			isBlazePro: getIsBlazePro( state ),
			isOneTapAuth: !! getCurrentQueryArguments( state )?.oneTapAuth,
			isGravatarFixedAccountLogin:
				isFromGravatar3rdPartyApp || isFromGravatarQuickEditor || isGravatarFlowWithEmail,
			isGravPoweredClient: isGravPoweredOAuth2Client( oauth2Client ),
		};
	},
	{
		sendEmailLogin,
		formUpdate,
		getAuthAccountType,
		loginUser,
		recordTracksEvent,
		resetAuthAccountType,
		resetMagicLoginRequestForm,
		cancelSocialAccountConnectLinking,
		createSocialUserFailed,
		loginSocialUser,
	}
)(
	localize(
		withBlackboxProtection( LoginForm, {
			feature: 'blackbox-login',
			flow: 'login',
		} )
	)
);
