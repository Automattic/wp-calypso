import config from '@automattic/calypso-config';
import page from '@automattic/calypso-router';
import { browserLocation } from '@automattic/calypso-url';
import { Button, WordPressLogo } from '@automattic/components';
import { Button as CoreButton } from '@wordpress/components';
import clsx from 'clsx';
import { localize } from 'i18n-calypso';
import { Component } from 'react';
import { connect } from 'react-redux';
import { getDefaultTwoFactorAuthType } from 'calypso/blocks/login/two-factor-authentication/get-default-two-factor-auth-type';
import EmptyContent from 'calypso/components/empty-content';
import { LoadingEllipsis } from 'calypso/components/loading-ellipsis';
import WooCommerceLogo from 'calypso/components/woocommerce-logo';
import wooDnaConfig from 'calypso/jetpack-connect/woo-dna-config';
import getGravatarOAuth2Flow from 'calypso/lib/get-gravatar-oauth2-flow';
import { recordMcpOAuthStep } from 'calypso/lib/login/mcp-oauth-step';
import {
	isGravPoweredOAuth2Client,
	isWPJobManagerOAuth2Client,
	isA4AOAuth2Client,
	isWooOAuth2Client,
} from 'calypso/lib/oauth2-clients';
import { login } from 'calypso/lib/paths';
import { isWebAuthnSupported } from 'calypso/lib/webauthn';
import {
	continueMcpOAuthLogin,
	getMcpOAuthLoginAttempt,
	matchMcpOAuthLoginAttempt,
} from 'calypso/login/mcp-oauth-context';
import { recordTracksEventWithClientId as recordTracksEvent } from 'calypso/state/analytics/actions';
import { getCurrentUser } from 'calypso/state/current-user/selectors';
import {
	wasImmediateLoginAttempted,
	wasManualRenewalImmediateLoginAttempted,
} from 'calypso/state/immediate-login/selectors';
import { rebootAfterLogin } from 'calypso/state/login/actions';
import {
	fetchMagicLoginAuthenticate,
	showMagicLoginLinkExpiredPage,
} from 'calypso/state/login/magic-login/actions';
import { LINK_EXPIRED_PAGE } from 'calypso/state/login/magic-login/constants';
import {
	forgetRequestedLink,
	wasLinkRequested,
} from 'calypso/state/login/magic-login/requested-links';
import {
	getRedirectToOriginal,
	getRedirectToSanitized,
	getTwoFactorNotificationSent,
	getTwoFactorSupportedAuthTypes,
	isTwoFactorEnabled,
} from 'calypso/state/login/selectors';
import { getOAuth2Client } from 'calypso/state/oauth2-clients/selectors';
import getCurrentQueryArguments from 'calypso/state/selectors/get-current-query-arguments';
import getInitialQueryArguments from 'calypso/state/selectors/get-initial-query-arguments';
import getMagicLoginCurrentView from 'calypso/state/selectors/get-magic-login-current-view';
import getMagicLoginRequestAuthError from 'calypso/state/selectors/get-magic-login-request-auth-error';
import getMagicLoginRequestedAuthSuccessfully from 'calypso/state/selectors/get-magic-login-requested-auth-successfully';
import getWccomFrom from 'calypso/state/selectors/get-wccom-from';
import isFetchingMagicLoginAuth from 'calypso/state/selectors/is-fetching-magic-login-auth';
import LoginContextProvider from '../login-context';
import {
	canConfirmSubscriptionWithoutLogin,
	isConfirmSubscriptionRedirect,
	isDifferentEmail,
	isPaywallConfirmSubscriptionRedirect,
} from '../redirect-logged-in/confirm-subscription';
import OneLoginLayout from '../wp-login/components/one-login-layout';
import ConfirmLoginDetails, { SwitchUserNote } from './confirm-login-details';
import EmailedLoginLinkExpired from './emailed-login-link-expired';
export class HandleEmailedLinkForm extends Component {
	state = {
		hasSubmitted: false,
		isRedirecting: this.shouldRedirectDirectlyToConfirmSubscription(),
	};

	constructor( props ) {
		super( props );

		if ( ! props.emailAddress || ! props.token ) {
			this.props.showMagicLoginLinkExpiredPage();
		}
	}

	componentDidMount() {
		const { emailAddress, token, isExpired } = this.props;
		const shouldDirectConfirm = this.state.isRedirecting;
		const isAutoSubmit =
			! shouldDirectConfirm &&
			this.props.clientId === config( 'wpcom_signup_id' ) &&
			token &&
			! isExpired &&
			! this.props.isImmediateLoginAttempt &&
			! wooDnaConfig( this.props.initialQuery ).isWooDnaFlow() &&
			! this.isConfirmSubscriptionAccountMismatch() &&
			wasLinkRequested( emailAddress );

		if ( emailAddress && token && ! isExpired ) {
			const needsConfirmation = ! isAutoSubmit && ! shouldDirectConfirm;
			const eventProps = {
				needs_confirmation: needsConfirmation,
			};
			if ( shouldDirectConfirm ) {
				eventProps.bypassed_login = true;
			}
			this.props.recordTracksEvent( 'calypso_login_email_link_handle_click_view', eventProps );
			if ( needsConfirmation ) {
				recordMcpOAuthStep( getMcpOAuthLoginAttempt( this.props.currentQuery ), {
					step: 'email_verify',
					result: 'required',
					method: 'email_link',
				} );
			}
		}

		if ( shouldDirectConfirm ) {
			browserLocation.replace( this.props.redirectTo );
		} else if ( isAutoSubmit ) {
			forgetRequestedLink( emailAddress );
			this.handleSubmit();
		}
	}

	shouldRedirectDirectlyToConfirmSubscription() {
		return (
			this.props.clientId === config( 'wpcom_signup_id' ) &&
			Boolean( this.props.emailAddress && this.props.token ) &&
			! this.props.currentUser &&
			! this.props.isExpired &&
			! this.props.isImmediateLoginAttempt &&
			! wooDnaConfig( this.props.initialQuery ).isWooDnaFlow() &&
			! isGravPoweredOAuth2Client( this.props.oauth2Client ) &&
			canConfirmSubscriptionWithoutLogin( this.props.redirectTo )
		);
	}

	isConfirmSubscriptionAccountMismatch() {
		return (
			isConfirmSubscriptionRedirect( this.props.redirectTo ) &&
			isDifferentEmail( this.props.currentUser?.email, this.props.emailAddress )
		);
	}

	handleSubmit = ( event ) => {
		if ( event ) {
			event.preventDefault();
		}

		this.setState( {
			hasSubmitted: true,
		} );

		// The login that the link is checked for, which the page may leave before the answer.
		this.mcpOAuthAttempt = getMcpOAuthLoginAttempt( this.props.currentQuery );

		// To customize the login experience for Gravatar-powered clients in the backend, e.g. SMS messages
		const flow = isGravPoweredOAuth2Client( this.props.oauth2Client )
			? getGravatarOAuth2Flow( this.props.oauth2Client )
			: null;

		this.props.fetchMagicLoginAuthenticate(
			this.props.token,
			this.props.redirectToOriginal,
			flow,
			false,
			null,
			this.props.emailAddress
		);
	};

	// Accepts `props` because `this.props` is not yet updated when called from
	// `UNSAFE_componentWillUpdate`, which left `twoFactorEnabled` with a stale value.
	// Users with 2FA enabled who tried to login with a magic link would be
	// redirected to the logged-out home instead of the authenticator prompt because
	// `twoFactorEnabled` was false.
	handleValidToken = ( props = this.props ) => {
		const {
			redirectToSanitized,
			twoFactorEnabled,
			twoFactorNotificationSent,
			twoFactorSupportedAuthTypes,
			oauth2Client,
			wccomFrom,
		} = props;

		if ( ! twoFactorEnabled ) {
			this.props.rebootAfterLogin(
				{ magic_login: 1 },
				...( this.mcpOAuthAttempt ? [ undefined, this.mcpOAuthAttempt ] : [] )
			);
		} else {
			const attempt = matchMcpOAuthLoginAttempt( this.mcpOAuthAttempt, props.currentQuery );
			recordMcpOAuthStep( attempt, { step: 'two_factor', result: 'required', method: 'other' } );
			continueMcpOAuthLogin( attempt );
			page(
				login( {
					twoFactorAuthType: getDefaultTwoFactorAuthType( {
						supportedAuthTypes: twoFactorSupportedAuthTypes,
						notificationSent: twoFactorNotificationSent,
						isWebAuthnSupportedByBrowser: isWebAuthnSupported(),
					} ),
					redirectTo: redirectToSanitized,
					oauth2ClientId: oauth2Client.id,
					wccomFrom,
				} )
			);

			this.setState( {
				isRedirecting: true,
			} );
		}
	};

	// @TODO: Please update https://github.com/Automattic/wp-calypso/issues/58453 if you are refactoring away from UNSAFE_* lifecycle methods!
	UNSAFE_componentWillUpdate( nextProps, nextState ) {
		const { authError, isAuthenticated, isFetching } = nextProps;

		if ( ! nextState.hasSubmitted || isFetching || nextState.isRedirecting ) {
			// Don't do anything here unless the browser has received the `POST` response
			return;
		}

		if ( authError || ! isAuthenticated ) {
			// @TODO if this is a 5XX, or timeout, show an error...?
			this.props.showMagicLoginLinkExpiredPage();
			return;
		}
		// We pass `nextProps` here because `this.props` is not yet updated during this lifecycle
		this.handleValidToken( nextProps );
	}

	render() {
		const {
			currentUser,
			emailAddress,
			isExpired,
			isFetching,
			translate,
			initialQuery,
			oauth2Client,
			redirectTo,
			transition,
			token,
			activate,
			wccomFrom,
			isWCCOM,
			isA4A,
			isJetpack,
		} = this.props;
		const isWooDna = wooDnaConfig( initialQuery ).isWooDnaFlow();
		const isGravPoweredClient = isGravPoweredOAuth2Client( oauth2Client );

		if ( isExpired && ! isFetching ) {
			const postId = new URLSearchParams( redirectTo ).get( 'redirect_to_blog_post_id' );

			return (
				<EmailedLoginLinkExpired
					redirectTo={ redirectTo }
					transition={ transition }
					token={ token }
					emailAddress={ emailAddress }
					postId={ postId }
					activate={ activate }
					isJetpack={ isJetpack }
				/>
			);
		}

		const isPaywallConfirmSubscription = isPaywallConfirmSubscriptionRedirect( redirectTo );

		let buttonLabel;
		if ( this.props.isImmediateLoginAttempt ) {
			buttonLabel = translate( 'Confirm Login to WordPress.com' );
		} else if ( isWooDna ) {
			buttonLabel = translate( 'Connect' );
		} else if ( wccomFrom === 'nux' ) {
			buttonLabel = translate( 'Continue to Woo Express' );
		} else if ( isWCCOM ) {
			buttonLabel = translate( 'Continue to WooCommerce.com' );
		} else if ( isA4A ) {
			buttonLabel = translate( 'Continue to Automattic for Agencies' );
		} else if ( isPaywallConfirmSubscription ) {
			buttonLabel = translate( 'Sign in and confirm' );
		} else {
			buttonLabel = translate( 'Continue to WordPress.com' );
		}

		if ( isGravPoweredClient ) {
			buttonLabel = translate( 'Continue' );
		}

		const action = (
			<Button primary disabled={ this.state.hasSubmitted } onClick={ this.handleSubmit }>
				{ buttonLabel }
			</Button>
		);

		// Other products keep the plain layout, which their own styles are written for.
		const isPlainWpcomLogin =
			this.props.clientId === config( 'wpcom_signup_id' ) &&
			! oauth2Client?.id &&
			! isWooDna &&
			! isJetpack &&
			wccomFrom !== 'nux';

		let title;
		if ( this.props.isManualRenewalImmediateLoginAttempt ) {
			title = translate( 'Update your payment details and renew your subscription' );
		} else if ( isWooDna ) {
			title = wooDnaConfig( initialQuery ).getServiceName();
		} else if ( isA4A ) {
			title = translate( 'Finish sign up using your WordPress.com account' );
		} else if ( isPaywallConfirmSubscription ) {
			title = translate( 'Confirm your subscription' );
		} else if ( isPlainWpcomLogin ) {
			title = translate( 'Log in to WordPress.com' );
		} else {
			title =
				this.props.clientId === config( 'wpcom_signup_id' )
					? translate( 'Welcome back!' )
					: translate( 'Continue to WordPress.com on your WordPress app' );
		}

		const line = isPaywallConfirmSubscription ? (
			<p>
				{ translate( 'You’ll sign in to WordPress.com as {{strong}}%(emailAddress)s{{/strong}}.', {
					args: { emailAddress },
					components: { strong: <strong /> },
				} ) }
			</p>
		) : (
			<ConfirmLoginDetails emailAddress={ emailAddress } username={ currentUser?.username } />
		);

		if ( isGravPoweredClient ) {
			return (
				<div
					className={ clsx( 'grav-powered-magic-link', {
						'grav-powered-magic-link--wp-job-manager': isWPJobManagerOAuth2Client( oauth2Client ),
					} ) }
				>
					<img src={ oauth2Client.icon } width={ 32 } height={ 32 } alt={ oauth2Client.title } />
					<EmptyContent
						action={ this.state.hasSubmitted ? <LoadingEllipsis /> : action }
						line={ line }
						title=""
					/>
				</div>
			);
		}

		const isConfirmSubscriptionMismatch = this.isConfirmSubscriptionAccountMismatch();
		const showLoadingLogo =
			isFetching ||
			( transition && this.state.hasSubmitted && ! isConfirmSubscriptionMismatch ) ||
			this.state.isRedirecting;
		// transition is a GET parameter for when the user is transitioning from email user to WPCom user
		if ( showLoadingLogo ) {
			if ( isWCCOM ) {
				return <WooCommerceLogo size={ 72 } className="wpcom-site__logo" />;
			}

			return <WordPressLogo size={ 72 } className="wpcom-site__logo" />;
		}

		if ( isConfirmSubscriptionMismatch ) {
			return (
				<EmptyContent
					action={ translate( 'Switch accounts and confirm' ) }
					actionCallback={ this.handleSubmit }
					actionDisabled={ this.state.hasSubmitted }
					className="magic-login__handle-link"
					line={
						<>
							<p>
								{ translate(
									'This link confirms the subscription for {{strong}}%(emailAddress)s{{/strong}}, but you’re signed in as {{strong}}%(currentUserEmail)s{{/strong}}.',
									{
										args: {
											emailAddress,
											currentUserEmail: currentUser.email,
										},
										components: { strong: <strong /> },
									}
								) }
							</p>
							<p>
								{ translate(
									'Continuing will sign you out of {{strong}}%(currentUserEmail)s{{/strong}} to confirm the subscription as {{strong}}%(emailAddress)s{{/strong}}. To stay signed in, open this link in a private window.',
									{
										args: {
											emailAddress,
											currentUserEmail: currentUser.email,
										},
										components: { strong: <strong /> },
									}
								) }
							</p>
						</>
					}
					secondaryAction={ translate( 'Cancel' ) }
					secondaryActionURL="/home"
					title={ translate( 'You’re signed in to a different account' ) }
				/>
			);
		}

		if ( isPlainWpcomLogin ) {
			const subHeading = isPaywallConfirmSubscription
				? translate( 'You’ll sign in to WordPress.com as {{strong}}%(emailAddress)s{{/strong}}.', {
						args: { emailAddress },
						components: { strong: <strong /> },
					} )
				: translate( 'Logging in as %(emailAddress)s', { args: { emailAddress } } );

			return (
				<LoginContextProvider initialHeading={ title } initialSubHeading={ subHeading }>
					<OneLoginLayout isJetpack={ false } hideSignupLink linkLogoToHome>
						{ ! isPaywallConfirmSubscription && currentUser?.username && (
							<SwitchUserNote username={ currentUser.username } />
						) }
						<CoreButton
							className="magic-login__continue"
							variant="primary"
							disabled={ this.state.hasSubmitted }
							isBusy={ this.state.hasSubmitted }
							onClick={ this.handleSubmit }
							__next40pxDefaultSize
						>
							{ buttonLabel }
						</CoreButton>
					</OneLoginLayout>
				</LoginContextProvider>
			);
		}

		return (
			! isFetching && (
				<EmptyContent
					action={ action }
					className={ clsx( 'magic-login__handle-link', {
						'magic-login__is-fetching-auth': isFetching,
					} ) }
					line={ line }
					title={ title }
				/>
			)
		);
	}
}

const mapState = ( state ) => {
	const redirectToOriginal = getRedirectToOriginal( state ) || '';
	const clientId = new URLSearchParams( redirectToOriginal.split( '?' )[ 1 ] ).get( 'client_id' );
	const oauth2Client = getOAuth2Client( state, clientId ) || {};

	return {
		redirectToOriginal,
		redirectToSanitized: getRedirectToSanitized( state ),
		authError: getMagicLoginRequestAuthError( state ),
		currentQuery: getCurrentQueryArguments( state ),
		currentUser: getCurrentUser( state ),
		isAuthenticated: getMagicLoginRequestedAuthSuccessfully( state ),
		isExpired: getMagicLoginCurrentView( state ) === LINK_EXPIRED_PAGE,
		isFetching: isFetchingMagicLoginAuth( state ),
		isImmediateLoginAttempt: wasImmediateLoginAttempted( state ),
		isManualRenewalImmediateLoginAttempt: wasManualRenewalImmediateLoginAttempted( state ),
		twoFactorEnabled: isTwoFactorEnabled( state ),
		twoFactorNotificationSent: getTwoFactorNotificationSent( state ),
		twoFactorSupportedAuthTypes: getTwoFactorSupportedAuthTypes( state ),
		initialQuery: getInitialQueryArguments( state ),
		isWCCOM: isWooOAuth2Client( oauth2Client ),
		isA4A: isA4AOAuth2Client( oauth2Client ),
		wccomFrom: getWccomFrom( state ),
		oauth2Client,
	};
};

const mapDispatch = {
	fetchMagicLoginAuthenticate,
	rebootAfterLogin,
	recordTracksEvent,
	showMagicLoginLinkExpiredPage,
};

export default connect( mapState, mapDispatch )( localize( HandleEmailedLinkForm ) );
