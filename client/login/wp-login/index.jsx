import config from '@automattic/calypso-config';
import page from '@automattic/calypso-router';
import { Gridicon } from '@automattic/components';
import { localizeUrl } from '@automattic/i18n-utils';
import { ExternalLink } from '@wordpress/components';
import isShallowEqual from '@wordpress/is-shallow-equal';
import { removeQueryArgs } from '@wordpress/url';
import clsx from 'clsx';
import { localize } from 'i18n-calypso';
import { Component } from 'react';
import { connect } from 'react-redux';
import LoginBlock from 'calypso/blocks/login';
import PasswordResetSuccessNotice from 'calypso/blocks/login/password-reset-success-notice';
import SignupExistingAccountNotice from 'calypso/blocks/login/signup-existing-account-notice';
import { isChatGPTLoginReturn } from 'calypso/blocks/login/utils/chatgpt-login-return';
import {
	getClaudeConnectorAutoStartRedirect,
	isClaudeLoginReturn,
} from 'calypso/blocks/login/utils/claude-connector';
import { isFocusedSocialLinkingService } from 'calypso/blocks/login/utils/focused-social-linking';
import { isClaudeConnectAwaitingLogin } from 'calypso/blocks/login/utils/pending-claude-connect';
import AsyncLoad from 'calypso/components/async-load';
import DocumentHead from 'calypso/components/data/document-head';
import LocaleSuggestions from 'calypso/components/locale-suggestions';
import Main from 'calypso/components/main';
import { parseGiftClaimPath } from 'calypso/gift-claim/claim-path';
import isAkismetRedirect from 'calypso/lib/akismet/is-akismet-redirect';
import {
	isJetpackCloudOAuth2Client,
	isA4AOAuth2Client,
	isBlazeProOAuth2Client,
	isWooOAuth2Client,
	isStudioAppOAuth2Client,
	isCrowdsignalOAuth2Client,
	isVIPOAuth2Client,
} from 'calypso/lib/oauth2-clients';
import { detectPartnerConfig, getPartnerFormattedWindowTitle } from 'calypso/lib/partner-branding';
import isPassportRedirect from 'calypso/lib/passport/is-passport-redirect';
import { login, lostPassword } from 'calypso/lib/paths';
import { isStudioCheckoutRedirect } from 'calypso/lib/studio/checkout-urls';
import { getHeaderText } from 'calypso/login/wp-login/hooks/get-header-text';
import {
	recordPageViewWithClientId as recordPageView,
	recordTracksEventWithClientId as recordTracksEvent,
	enhanceWithSiteType,
} from 'calypso/state/analytics/actions';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';
import { wasManualRenewalImmediateLoginAttempted } from 'calypso/state/immediate-login/selectors';
import {
	getRedirectToOriginal,
	getSocialAccountIsLinking,
	getSocialAccountLinkEmail,
	getSocialAccountLinkService,
	getTwoFactorAuthNonce,
} from 'calypso/state/login/selectors';
import { getCurrentOAuth2Client } from 'calypso/state/oauth2-clients/ui/selectors';
import getCurrentLocaleSlug from 'calypso/state/selectors/get-current-locale-slug';
import getCurrentQueryArguments from 'calypso/state/selectors/get-current-query-arguments';
import getCurrentRoute from 'calypso/state/selectors/get-current-route';
import getInitialQueryArguments from 'calypso/state/selectors/get-initial-query-arguments';
import getIsBlazePro from 'calypso/state/selectors/get-is-blaze-pro';
import getIsJetpackApp from 'calypso/state/selectors/get-is-jetpack-app';
import getIsWCCOM from 'calypso/state/selectors/get-is-wccom';
import getIsWoo from 'calypso/state/selectors/get-is-woo';
import isWooJPCFlow, {
	isWooCommercePaymentsOnboardingFlow,
} from 'calypso/state/selectors/is-woo-jpc-flow';
import { withEnhancers } from 'calypso/state/utils';
import { getConnectionFlowFromRedirectTo } from '../connection-flow';
import LoginContextProvider, { LoginContext } from '../login-context';
import OneLoginFooter from './components/one-login-footer';
import OneLoginLayout from './components/one-login-layout';
import GravPoweredLoginBlockFooter from './gravatar/grav-powered-login-block-footer';
import getHeadingSubText from './hooks/get-heading-subtext';
import getNoThanksRedirectUrl from './hooks/get-no-thanks-redirect';

import './style.scss';

const loadGiftAttachedNotice = () =>
	import(
		/* webpackChunkName: "async-load-calypso-gift-claim-gift-attached-notice" */ 'calypso/gift-claim/gift-attached-notice'
	);

export class Login extends Component {
	static defaultProps = { isJetpack: false, isLoginView: true };
	static contextType = LoginContext;

	state = {
		usernameOrEmail: '',
		isSocialReturnSettled: false,
		// Whether the account just created with ChatGPT is logging in, which leaves this page.
		isChatGPTSignupLogin: false,
	};

	constructor( props ) {
		super();

		this.state.usernameOrEmail = props.emailQueryParam ?? '';
	}

	componentDidMount() {
		this.recordPageView();
		this.updateHeadingText();
	}

	componentDidUpdate( prevProps ) {
		// Record page view if relevant props changed
		if ( this.props.twoFactorAuthType !== prevProps.twoFactorAuthType ) {
			this.recordPageView();
		}
		if ( this.props.socialConnect !== prevProps.socialConnect ) {
			this.recordPageView();
		}

		// List all props that affect the heading text
		const headingProps = [
			'twoFactorAuthType',
			'hasTwoFactorEmailNonce',
			'isManualRenewalImmediateLoginAttempt',
			'socialConnect',
			'linkingSocialService',
			'focusedLinkingService',
			'focusedLinkingEmail',
			'action',
			'oauth2Client',
			'isWooJPC',
			'isJetpack',
			'isJetpackApp',
			'isWCCOM',
			'isBlazePro',
			'isFromAkismet',
			'isFromPassport',
			'isFromStudioCheckout',
			'isFromAutomatticForAgenciesPlugin',
			'isUnifiedConnectionFlow',
			'connectorPlugins',
			'partnerConfig',
			'isGravPoweredClient',
			'isLoginView',
			'isUserLoggedIn',
			'redirectTo',
			'currentQuery',
			'translate',
		];

		// By content, because connectorPlugins is a new array on every store update, and a needless
		// update would replace the heading of a screen that set its own, e.g. the login code screen.
		const headingChanged = headingProps.some(
			( key ) => ! isShallowEqual( this.props[ key ], prevProps[ key ] )
		);

		if ( headingChanged ) {
			this.updateHeadingText();
		}
	}

	recordPageView() {
		const { socialConnect, twoFactorAuthType } = this.props;

		let url = '/log-in';
		let title = 'Login';

		if ( twoFactorAuthType ) {
			const authTypeTitle =
				twoFactorAuthType.charAt( 0 ).toUpperCase() + twoFactorAuthType.slice( 1 );
			url += `/${ twoFactorAuthType }`;
			title += ` > Two-Step Authentication > ${ authTypeTitle }`;
		}

		if ( socialConnect ) {
			url += `/${ socialConnect }`;
			title += ' > Social Connect';
		}

		this.props.recordPageView( url, title );
	}

	handleUsernameChange( usernameOrEmail ) {
		this.setState( { usernameOrEmail } );
	}

	handleSocialReturnSettled = () => this.setState( { isSocialReturnSettled: true } );

	handleChatGPTSignupLogin = () => this.setState( { isChatGPTSignupLogin: true } );

	isPassingThrough() {
		const { isChatGPTReturn, isClaudeTransition } = this.props;
		const { isChatGPTSignupLogin, isSocialReturnSettled } = this.state;

		return (
			isChatGPTSignupLogin ||
			( ! isSocialReturnSettled && ( isClaudeTransition || isChatGPTReturn ) )
		);
	}

	renderI18nSuggestions() {
		const { isClaudeTransition, isLoginView, locale, path, socialService } = this.props;

		if ( ! isLoginView ) {
			return null;
		}

		// The code works once. A link that keeps it adds a page that waits for the button forever.
		const suggestionsPath =
			socialService === 'chatgpt'
				? removeQueryArgs( path, 'code', 'state', 'error', 'error_description' )
				: path;

		// Hidden rather than left out: it sets the locale when it mounts, which makes this page
		// replace the heading of a screen that set its own.
		return (
			<div hidden={ ! isClaudeTransition && this.isPassingThrough() }>
				<LocaleSuggestions locale={ locale } path={ suggestionsPath } />
			</div>
		);
	}

	handleLostPasswordClick = ( event ) => {
		event.preventDefault();
		this.props.recordTracksEvent( 'calypso_login_reset_password_link_click' );
		page(
			login( {
				redirectTo: this.props.redirectTo,
				locale: this.props.locale,
				action:
					this.props.isWooJPC || this.props.isJetpack ? 'jetpack/lostpassword' : 'lostpassword',
				oauth2ClientId: this.props.oauth2Client && this.props.oauth2Client.id,
				from: this.props.currentQuery?.from,
			} )
		);
	};

	/**
	 * Where "Lost your password?" goes, shared by its footer and password label row copies.
	 *
	 * Jetpack, Woo and OAuth2 sign-ins stay on the Calypso screen: it carries the
	 * passwordless magic-link branch and the client context, and wp-login.php has neither.
	 */
	getLostPasswordLinkProps() {
		const keepCalypsoForm =
			this.props.isWooJPC || this.props.isJetpack || !! this.props.oauth2Client;

		if ( keepCalypsoForm ) {
			return { href: '/', onClick: this.handleLostPasswordClick };
		}

		return {
			// No redirect_to. wp-login.php honours it in place of checkemail=confirm, and
			// the recovery-email and SMS steps hang off checkemail=confirm.
			href: lostPassword( { locale: this.props.locale } ),
			rel: 'external',
			onClick: () => this.props.recordTracksEvent( 'calypso_login_reset_password_link_click' ),
		};
	}

	/**
	 * The footer's copy, which is where this link lives below 960px.
	 */
	getLostPasswordLink() {
		if ( this.props.twoFactorAuthType ) {
			return null;
		}

		return (
			<a className="one-login__footer-link" { ...this.getLostPasswordLinkProps() }>
				{ this.props.translate( 'Lost your password?' ) }
			</a>
		);
	}

	/**
	 * The same link on the form: on the email field's label row for the stacked login, at every
	 * width, otherwise on the password field's for desktop, with the footer's hidden there.
	 */
	getLostPasswordFormLink() {
		if ( this.props.twoFactorAuthType ) {
			return null;
		}

		return (
			<a className="login__form-lost-password" { ...this.getLostPasswordLinkProps() }>
				{ this.props.translate( 'Lost your password?' ) }
			</a>
		);
	}

	/**
	 * The main WordPress.com login, for logged-out visitors, stacks the social buttons above the
	 * form. Partner, OAuth2, connection, Akismet and Studio checkout logins keep the side-by-side
	 * layout.
	 */
	isStackedLogin() {
		return (
			this.props.isLoginView &&
			! this.props.isUserLoggedIn &&
			! this.props.isGravPoweredClient &&
			! this.props.isJetpack &&
			! this.props.isUnifiedConnectionFlow &&
			! this.props.oauth2Client &&
			! this.props.isWoo &&
			! this.props.isFromAkismet &&
			! this.props.isFromStudioCheckout
		);
	}

	getLoginLink() {
		return (
			<a
				className="one-login__footer-link"
				href="/"
				onClick={ ( event ) => {
					event.preventDefault();
					page(
						login( {
							redirectTo: this.props.redirectTo,
							locale: this.props.locale,
							oauth2ClientId: this.props.oauth2Client && this.props.oauth2Client.id,
							from: this.props.currentQuery?.from,
							isJetpack: this.props.isJetpack,
						} )
					);
				} }
			>
				<Gridicon icon="arrow-left" size={ 18 } />
				{ this.props.translate( 'Back to Login' ) }
			</a>
		);
	}

	getSupportLink() {
		return (
			<ExternalLink
				className="one-login__footer-link"
				href="/support/category/manage-your-account/account-settings/"
			>
				{ this.props.translate( 'Support' ) }
			</ExternalLink>
		);
	}

	renderContent( isSocialFirst, hasSignupLinkBelowButtons ) {
		const {
			clientId,
			domain,
			isJetpack,
			isGravPoweredClient,
			oauth2Client,
			socialConnect,
			twoFactorAuthType,
			socialService,
			socialServiceResponse,
			fromSite,
			locale,
			signupUrl,
			action,
			currentRoute,
			isLoginView,
		} = this.props;

		// It's used to toggle UIs for the login page of Gravatar powered clients only (excluding 2FA relevant pages).
		const isGravPoweredLoginPage =
			isGravPoweredClient &&
			! currentRoute.startsWith( '/log-in/push' ) &&
			! currentRoute.startsWith( '/log-in/authenticator' ) &&
			! currentRoute.startsWith( '/log-in/email' ) &&
			! currentRoute.startsWith( '/log-in/sms' ) &&
			! currentRoute.startsWith( '/log-in/webauthn' ) &&
			! currentRoute.startsWith( '/log-in/backup' );

		const isStackedLogin = this.isStackedLogin();

		// Gravatar-powered clients and Woo render their own lost-password link.
		const lostPasswordFormLink =
			hasSignupLinkBelowButtons && ! this.props.isWoo ? this.getLostPasswordFormLink() : undefined;

		const footer = isGravPoweredLoginPage ? (
			<GravPoweredLoginBlockFooter />
		) : (
			<OneLoginFooter
				isLoginView={ isLoginView }
				signupUrl={ signupUrl }
				showSignupPrompt={ hasSignupLinkBelowButtons }
				isNewHereSignupPrompt={ isStackedLogin }
				lostPasswordLink={ isStackedLogin ? undefined : this.getLostPasswordLink() }
				lostPasswordLinkMobileOnly={ !! lostPasswordFormLink }
				loginLink={ this.getLoginLink() }
				supportLink={ this.getSupportLink() }
			/>
		);

		return (
			<LoginBlock
				action={ action }
				twoFactorAuthType={ twoFactorAuthType }
				socialConnect={ socialConnect }
				clientId={ clientId }
				isJetpack={ isJetpack }
				isGravPoweredClient={ isGravPoweredClient }
				isGravPoweredLoginPage={ isGravPoweredLoginPage }
				oauth2Client={ oauth2Client }
				socialService={ socialService }
				socialServiceResponse={ socialServiceResponse }
				domain={ domain }
				fromSite={ fromSite }
				lostPasswordLink={ lostPasswordFormLink }
				isSocialAboveForm={ isStackedLogin }
				footer={ this.isPassingThrough() ? null : footer }
				onChatGPTSignupLogin={ this.handleChatGPTSignupLogin }
				onSocialReturnSettled={ this.handleSocialReturnSettled }
				locale={ locale }
				handleUsernameChange={ this.handleUsernameChange.bind( this ) }
				signupUrl={ signupUrl }
				isSocialFirst={ isSocialFirst }
			/>
		);
	}

	updateHeadingText() {
		const { translate } = this.props;
		const { headingText, subHeadingPrimary, subHeadingSecondary } = getInitialHeadingState(
			{ ...this.props, isClaudeConnectPending: isClaudeConnectAwaitingLogin() },
			translate
		);

		this.context.setHeaders( {
			heading: headingText,
			subHeading: subHeadingPrimary,
			subHeadingSecondary,
		} );
	}

	getNoThanksRedirectUrl() {
		const { currentRoute, currentQuery } = this.props;

		return getNoThanksRedirectUrl( {
			currentRoute,
			currentQuery,
		} );
	}

	render() {
		const {
			locale,
			translate,
			isGenericOauth,
			isGravPoweredClient,
			isJetpack,
			action,
			partnerConfig,
		} = this.props;

		const canonicalUrl = localizeUrl( 'https://wordpress.com/log-in', locale );

		// TODO: remove isGravPoweredClient when login pages are unified.
		const isSocialFirst = ! isGravPoweredClient;

		const isStackedLogin = this.isStackedLogin();

		// In desktop layouts, the signup link goes below the buttons and "Lost your password?" goes on
		// the form. Mobile layouts keep both in the top bar and footer. Gravatar-powered logins have their own layout.
		const hasSignupLinkBelowButtons =
			this.props.isLoginView && ! this.props.isUserLoggedIn && ! isGravPoweredClient;

		const giftClaim = config.isEnabled( 'checkout/wpcom-gift' )
			? parseGiftClaimPath( this.props.redirectTo )
			: null;

		// Each returns null when it has nothing to say.
		const notices = (
			<>
				<PasswordResetSuccessNotice />
				<SignupExistingAccountNotice />
				{ giftClaim && (
					<AsyncLoad
						require={ loadGiftAttachedNotice }
						placeholder={ null }
						blogId={ giftClaim.blogId }
						claimKey={ giftClaim.claimKey }
					/>
				) }
			</>
		);

		const mainContent = (
			<Main
				className={ clsx( 'wp-login__main', {
					'is-social-first': isSocialFirst,
					'is-stacked-login': isStackedLogin,
					'is-generic-oauth': isGenericOauth,
					'is-jetpack': isJetpack,
				} ) }
			>
				{ isGravPoweredClient && this.renderI18nSuggestions() }

				<DocumentHead
					title={ getPartnerFormattedWindowTitle(
						translate( 'Log in', { textOnly: true } ),
						partnerConfig
					) }
					skipTitleFormatting
					link={ [ { rel: 'canonical', href: canonicalUrl } ] }
					meta={ [
						{
							name: 'description',
							content: translate(
								'Log in to your WordPress.com account to manage your website, publish content, and access all your tools securely and easily.'
							),
						},
					] }
				/>

				<div className="wp-login__container">
					{ this.renderContent( isSocialFirst, hasSignupLinkBelowButtons ) }
				</div>

				{ ! isGravPoweredClient && this.renderI18nSuggestions() }
			</Main>
		);

		const isLostPasswordView = action === 'lostpassword' || action === 'jetpack/lostpassword';
		// The login form sits beside the social buttons, so it needs the wider, centered layout.
		// Lost password and two-step screens follow the layout's default: the 432px account
		// template, or centered with a logo above the title.
		const isLoginFormView = ! isLostPasswordView && ! this.props.twoFactorAuthType;

		return (
			<>
				{ ! isGravPoweredClient && (
					<OneLoginLayout
						isJetpack={ isJetpack }
						isUnifiedConnectionFlow={ this.props.isUnifiedConnectionFlow }
						connectorPlugins={ this.props.connectorPlugins }
						signupUrl={ this.props.signupUrl }
						isLostPasswordView={ isLostPasswordView }
						columnWidth={ isLoginFormView && ! isStackedLogin ? 6 : undefined }
						isCentered={ ( isLoginFormView && ! isStackedLogin ) || undefined }
						// The footer carries the route to signup on desktop instead.
						signupLinkMobileOnly={ hasSignupLinkBelowButtons }
						isPassingThrough={ this.isPassingThrough() }
						noThanksRedirectUrl={ this.getNoThanksRedirectUrl() }
						notice={ notices }
						linkLogoToHome
					>
						{ mainContent }
					</OneLoginLayout>
				) }
				{ isGravPoweredClient && mainContent }
			</>
		);
	}
}

function getInitialHeadingState( props, translate ) {
	const {
		twoFactorAuthType,
		hasTwoFactorEmailNonce,
		isManualRenewalImmediateLoginAttempt,
		socialConnect,
		linkingSocialService,
		action,
		oauth2Client,
		isWooJPC,
		isJetpack,
		isJetpackApp,
		isWCCOM,
		isBlazePro,
		isFromAkismet,
		isFromPassport,
		isFromStudioCheckout,
		isFromAutomatticForAgenciesPlugin,
		isUnifiedConnectionFlow,
		connectorPlugins,
		partnerConfig,
		isGravPoweredClient,
		currentQuery,
		isUserLoggedIn: isLoggedIn,
		focusedLinkingService,
		focusedLinkingEmail,
		isClaudeConnectPending,
	} = props;

	const isSocialFirst = ! isGravPoweredClient;

	// The focused "confirm it's you" link screen only replaces the login form itself.
	const isFocusedLinkingView =
		Boolean( focusedLinkingService ) && ! twoFactorAuthType && ! socialConnect && ! action;

	const headingText = getHeaderText( {
		isSocialFirst,
		twoFactorAuthType,
		isManualRenewalImmediateLoginAttempt,
		socialConnect,
		// Only the focused services name themselves here, so others keep today's heading.
		linkingSocialService: linkingSocialService ?? focusedLinkingService,
		focusedLinkingService: isFocusedLinkingView ? focusedLinkingService : null,
		isClaudeConnectPending: isClaudeConnectPending && ! isFocusedLinkingView,
		action,
		oauth2Client,
		isWooJPC,
		isJetpack,
		isJetpackApp,
		isWCCOM,
		isBlazePro,
		isFromAkismet,
		isFromPassport,
		isFromStudioCheckout,
		isFromAutomatticForAgenciesPlugin,
		isUnifiedConnectionFlow,
		connectorPlugins,
		partnerConfig,
		isGravPoweredClient,
		currentQuery,
		translate,
		isUserLoggedIn: isLoggedIn,
	} );

	const headingSubText = getHeadingSubText( {
		isSocialFirst,
		twoFactorAuthType,
		hasTwoFactorEmailNonce,
		action,
		translate,
		isWooJPC,
		partnerConfig,
		isUnifiedConnectionFlow,
		connectorPlugins,
		focusedLinkingService: isFocusedLinkingView ? focusedLinkingService : null,
		focusedLinkingEmail: isFocusedLinkingView ? focusedLinkingEmail : null,
	} );

	if (
		isSocialFirst &&
		props.isLoginView &&
		! isLoggedIn &&
		! action &&
		currentQuery?.lostpassword_flow !== 'true' &&
		config.isEnabled( 'checkout/wpcom-gift' ) &&
		parseGiftClaimPath( props.redirectTo )
	) {
		return {
			headingText,
			subHeadingPrimary: translate( 'Log in to your WordPress.com account to claim your gift.' ),
			subHeadingSecondary: headingSubText?.primary,
		};
	}

	return {
		headingText,
		subHeadingPrimary: headingSubText?.primary,
		subHeadingSecondary: headingSubText?.secondary,
	};
}

function isOnWayToOrFromClaude( loginPage ) {
	return Boolean(
		getClaudeConnectorAutoStartRedirect( loginPage ) || isClaudeLoginReturn( loginPage )
	);
}

const LoginWithContext = ( props ) => {
	const { translate } = props;
	const { headingText, subHeadingPrimary, subHeadingSecondary } = getInitialHeadingState(
		props,
		translate
	);

	return (
		<LoginContextProvider
			initialHeading={ headingText }
			initialSubHeading={ subHeadingPrimary }
			initialSubHeadingSecondary={ subHeadingSecondary }
		>
			<Login { ...props } translate={ translate } />
		</LoginContextProvider>
	);
};

export default connect(
	( state, props ) => {
		const currentQuery = getCurrentQueryArguments( state );
		const oauth2Client = getCurrentOAuth2Client( state );
		const currentRoute = getCurrentRoute( state );

		const { isUnifiedConnectionFlow, connectorPlugins } = getConnectionFlowFromRedirectTo(
			getRedirectToOriginal( state ),
			currentQuery
		);

		const linkService = getSocialAccountLinkService( state );
		const socialAccountIsLinking = getSocialAccountIsLinking( state );
		const hasFocusedLink = socialAccountIsLinking && isFocusedSocialLinkingService( linkService );

		const isLoginView =
			! props.twoFactorAuthType &&
			! props.socialConnect &&
			// React lost password screen.
			! currentRoute.includes( '/lostpassword' ) &&
			// When user clicks on the signup link, it changes the route but it doesn't immediately render the signup page
			// So we need to check if the current route is not the signup route to avoid flickering
			! currentRoute.includes( '/start' );

		// Someone already logged in gets the choice to continue as that account instead.
		const isClaudeTransition =
			isLoginView &&
			! isUserLoggedIn( state ) &&
			isOnWayToOrFromClaude( {
				currentQuery,
				currentRoute,
				initialQuery: getInitialQueryArguments( state ),
				isJetpack: props.isJetpack,
				isWoo: getIsWoo( state ),
				oauth2Client,
				redirectTo: getRedirectToOriginal( state ),
				socialAccountIsLinking,
				socialService: props.socialService,
			} );

		const partnerConfig = detectPartnerConfig( oauth2Client );

		// A link already under way shows its own screen, and the ChatGPT button isn't on it.
		const isChatGPTReturn =
			isLoginView &&
			! isUserLoggedIn( state ) &&
			! hasFocusedLink &&
			isChatGPTLoginReturn( {
				allowedSocialServices: partnerConfig?.ssoProviders,
				currentQuery,
				currentRoute,
				initialQuery: getInitialQueryArguments( state ),
				isJetpack: props.isJetpack,
				isWoo: getIsWoo( state ),
				oauth2Client,
			} );

		return {
			isChatGPTReturn,
			isClaudeTransition,
			focusedLinkingService: hasFocusedLink ? linkService : null,
			focusedLinkingEmail: hasFocusedLink ? getSocialAccountLinkEmail( state ) : null,
			locale: getCurrentLocaleSlug( state ),
			oauth2Client,
			isLoginView,
			emailQueryParam:
				currentQuery.email_address || getInitialQueryArguments( state ).email_address,
			isFromAkismet: isAkismetRedirect(
				new URLSearchParams( getRedirectToOriginal( state )?.split( '?' )[ 1 ] ).get( 'back' )
			),
			isFromPassport: isPassportRedirect( getRedirectToOriginal( state ) ),
			isFromStudioCheckout: isStudioCheckoutRedirect( getRedirectToOriginal( state ) ),
			isWooJPC: isWooJPCFlow( state ),
			isWCCOM: getIsWCCOM( state ),
			isWoo: getIsWoo( state ),
			isBlazePro: getIsBlazePro( state ),
			isJetpackApp: getIsJetpackApp( state ),
			// This applies to all oauth screens except for A4A, Blaze Pro, Jetpack, Woo.
			isGenericOauth:
				oauth2Client &&
				! isA4AOAuth2Client( oauth2Client ) &&
				! isBlazeProOAuth2Client( oauth2Client ) &&
				! isJetpackCloudOAuth2Client( oauth2Client ) &&
				! isWooOAuth2Client( oauth2Client ) &&
				! isCrowdsignalOAuth2Client( oauth2Client ) &&
				! isStudioAppOAuth2Client( oauth2Client ) &&
				! isVIPOAuth2Client( oauth2Client ),
			currentRoute,
			currentQuery,
			redirectTo: getRedirectToOriginal( state ),
			isFromAutomatticForAgenciesPlugin:
				'automattic-for-agencies-client' === getCurrentQueryArguments( state )?.from ||
				'automattic-for-agencies-client' ===
					new URLSearchParams( getRedirectToOriginal( state )?.split( '?' )[ 1 ] ).get( 'from' ),
			isUnifiedConnectionFlow,
			connectorPlugins,
			partnerConfig,
			isManualRenewalImmediateLoginAttempt: wasManualRenewalImmediateLoginAttempted( state ),
			isUserLoggedIn: isUserLoggedIn( state ),
			hasTwoFactorEmailNonce: !! getTwoFactorAuthNonce( state, 'email' ),
			isWooPaymentsFlow: isWooCommercePaymentsOnboardingFlow( state ),
		};
	},
	{
		recordPageView: withEnhancers( recordPageView, [ enhanceWithSiteType ] ),
		recordTracksEvent,
	}
)( localize( LoginWithContext ) );
