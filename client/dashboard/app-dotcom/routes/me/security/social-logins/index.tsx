import {
	connectSocialUserMutation,
	disconnectSocialUserMutation,
	userSettingsQuery,
} from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { Icon, __experimentalVStack as VStack } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { Link } from '@wordpress/ui';
import { getQueryArgs } from '@wordpress/url';
import { useState } from 'react';
import { hasChatGPTSettingsCallback } from '../../../../../account/social-logins/callback';
import {
	getChatGPTDescription,
	hasOtherLogin,
} from '../../../../../account/social-logins/chatgpt-settings';
import AppleLogin from '../../../../../account/social-logins/components/apple-login';
import ClaudeLogin from '../../../../../account/social-logins/components/claude-login';
import GitHubLogin from '../../../../../account/social-logins/components/github-login';
import GoogleLogin from '../../../../../account/social-logins/components/google-login';
import OAuth2Login from '../../../../../account/social-logins/components/oauth2-login';
import PayPalLogin from '../../../../../account/social-logins/components/paypal-login';
import { useAnalytics } from '../../../../../app/analytics';
import { useAuth } from '../../../../../app/auth';
import Breadcrumbs from '../../../../../app/breadcrumbs';
import { withSnackbar } from '../../../../../app/snackbars/with-snackbar';
import { ActionList } from '../../../../../components/action-list';
import ConfirmModal from '../../../../../components/confirm-modal';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import SVGIcon from '../../../../../components/svg-icon';
import AppleIcon from '../../../../../images/apple-logo.svg';
import ChatGPTIcon from '../../../../../images/chatgpt-logo.svg';
import ClaudeIcon from '../../../../../images/claude-logo.svg';
import GitHubIcon from '../../../../../images/github-logo.svg';
import GoogleIcon from '../../../../../images/google-logo.svg';
import PayPalIcon from '../../../../../images/paypal-logo.svg';
import { wpcomLink } from '../../../../../utils/link';
import { shouldShowSignInWithChatGPT } from '../../../../../utils/sign-in-with-chatgpt';
import { securitySocialLoginsRoute } from './route';
import type { SocialLoginButtonProps } from '../../../../../account/social-logins/types';
import type { SocialLoginConnection, ConnectSocialUserArgs } from '@automattic/api-core';

const SocialLoginIcon = ( {
	service,
	decoration,
	hasMonochromeIcon = false,
}: {
	service: string;
	decoration: string;
	hasMonochromeIcon?: boolean;
} ) => {
	const icon = hasMonochromeIcon ? (
		<SVGIcon
			icon={ decoration }
			name={ `${ service.toLowerCase() }-logo` }
			style={ { color: 'inherit' } }
			role="img"
			aria-label={ service }
		/>
	) : (
		<img src={ decoration } alt={ service } style={ { width: '24px', height: '24px' } } />
	);

	return <Icon icon={ icon } />;
};

const SocialLoginItem = ( {
	service,
	decoration,
	hasMonochromeIcon = false,
	connectedLink,
	description,
	renderButton,
}: {
	service: string;
	decoration: string;
	hasMonochromeIcon?: boolean;
	/** Shown under the row's email while the service is connected. */
	connectedLink?: React.ReactNode;
	description?: React.ReactNode;
	renderButton: ( {
		isConnected,
		responseHandler,
		handleDisconnect,
		isLoading,
	}: SocialLoginButtonProps ) => React.ReactNode;
} ) => {
	const { user } = useAuth();
	const router = useRouter();
	const { recordTracksEvent } = useAnalytics();

	const { mutate: disconnectSocialUser, isPending: isDisconnectingSocialUser } = useMutation(
		withSnackbar( disconnectSocialUserMutation(), {
			success: sprintf(
				/* translators: %s is the name of the social login */
				__( '%s login disconnected.' ),
				service
			),
			error: { source: 'server' },
		} )
	);
	const lowerCaseService = service.toLowerCase();

	const { mutate: connectSocialUser, isPending: isConnectingSocialUser } = useMutation(
		withSnackbar( connectSocialUserMutation(), {
			success: sprintf(
				/* translators: %s is the name of the social login */
				__( '%s login connected.' ),
				service
			),
			error: { source: 'server' },
		} )
	);

	const [ isRemoveDialogOpen, setIsRemoveDialogOpen ] = useState( false );

	const socialLoginConnection = user.social_login_connections?.find(
		( connection: SocialLoginConnection ) => connection.service === lowerCaseService
	);
	const isConnected = !! socialLoginConnection;
	const email = socialLoginConnection?.service_user_email;

	const responseHandler = ( data: ConnectSocialUserArgs ) => {
		// Redirect to remove the query args
		router.navigate( {
			to: securitySocialLoginsRoute.fullPath,
		} );
		connectSocialUser( data );
	};

	const disconnectSocialLogin = () => {
		recordTracksEvent( 'calypso_dashboard_security_social_logins_disconnect_click', {
			social_account_type: lowerCaseService,
		} );
		disconnectSocialUser( lowerCaseService, {
			onSettled: () => {
				setIsRemoveDialogOpen( false );
			},
		} );
	};

	return (
		<>
			<ActionList.ActionItem
				title={ service }
				description={
					description || ( isConnected && connectedLink ) ? (
						<VStack as="span" spacing={ 1 }>
							{ email && <span>{ email }</span> }
							{ description && <span>{ description }</span> }
							{ isConnected && connectedLink }
						</VStack>
					) : (
						email
					)
				}
				decoration={
					<SocialLoginIcon
						service={ service }
						decoration={ decoration }
						hasMonochromeIcon={ hasMonochromeIcon }
					/>
				}
				actions={ renderButton( {
					isConnected,
					responseHandler,
					handleDisconnect: () => {
						recordTracksEvent( 'calypso_dashboard_security_social_logins_disconnect_dialog_open', {
							social_account_type: lowerCaseService,
						} );
						setIsRemoveDialogOpen( true );
					},
					isLoading: isConnectingSocialUser,
				} ) }
			/>
			<ConfirmModal
				isOpen={ isRemoveDialogOpen }
				confirmButtonProps={ {
					label: __( 'Remove social login' ),
					isBusy: isDisconnectingSocialUser,
					disabled: isDisconnectingSocialUser,
				} }
				onCancel={ () => setIsRemoveDialogOpen( false ) }
				onConfirm={ disconnectSocialLogin }
			>
				{ sprintf(
					/* translators: %s is the name of the social login */
					__( 'Are you sure you want to remove %s social login?' ),
					service
				) }
			</ConfirmModal>
		</>
	);
};

function ChatGPTLoginItem( { redirectUri }: { redirectUri?: string } ) {
	const { user } = useAuth();
	const connections = user.social_login_connections ?? [];
	const connected = connections.some( ( { service } ) => service === 'chatgpt' );
	const checkPassword = connected && ! hasOtherLogin( connections );
	const { data } = useQuery( { ...userSettingsQuery(), enabled: checkPassword } );
	const blockDisconnect = checkPassword && data?.is_passwordless_user !== false;

	// Until launch, only a URL with `signin_chatgpt=1` offers to connect. A return from ChatGPT
	// shows the row too, because the row finishes the connection. Connecting clears the query.
	const [ showConnect ] = useState(
		() =>
			typeof window !== 'undefined' &&
			shouldShowSignInWithChatGPT(
				getQueryArgs( window.location.href ),
				hasChatGPTSettingsCallback() && { service: 'chatgpt' }
			)
	);

	if ( ! connected && ! showConnect ) {
		return null;
	}

	return (
		<SocialLoginItem
			service="ChatGPT"
			decoration={ ChatGPTIcon }
			hasMonochromeIcon
			description={ getChatGPTDescription(
				connected,
				checkPassword && data?.is_passwordless_user
			) }
			renderButton={ ( props ) => (
				<OAuth2Login
					{ ...props }
					service="chatgpt"
					redirectUri={ redirectUri }
					blockDisconnect={ blockDisconnect }
				/>
			) }
		/>
	);
}

export default function SecuritySocialLoginsScreen() {
	const { recordTracksEvent } = useAnalytics();
	const redirectUri =
		typeof window !== 'undefined' ? window.location.origin + window.location.pathname : undefined;

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					title={ __( 'Social logins' ) }
					description={ __( 'Log in faster with the accounts you already use.' ) }
				/>
			}
		>
			<ActionList>
				<SocialLoginItem
					service="Google"
					decoration={ GoogleIcon }
					renderButton={ ( { isConnected, responseHandler, handleDisconnect, isLoading } ) => (
						<GoogleLogin
							isConnected={ isConnected }
							responseHandler={ responseHandler }
							handleDisconnect={ handleDisconnect }
							isLoading={ isLoading }
						/>
					) }
				/>
				<SocialLoginItem
					service="Apple"
					decoration={ AppleIcon }
					hasMonochromeIcon
					renderButton={ ( { isConnected, responseHandler, handleDisconnect, isLoading } ) => (
						<AppleLogin
							isConnected={ isConnected }
							responseHandler={ responseHandler }
							handleDisconnect={ handleDisconnect }
							isLoading={ isLoading }
						/>
					) }
				/>
				{ config.isEnabled( 'sign-in-with-claude' ) && (
					<SocialLoginItem
						service="Claude"
						decoration={ ClaudeIcon }
						connectedLink={
							<Link
								href={ wpcomLink( '/me/connect-claude' ) }
								openInNewTab
								rel="noopener noreferrer"
								onClick={ () =>
									recordTracksEvent(
										'calypso_dashboard_security_social_logins_connector_link_click',
										{ social_account_type: 'claude' }
									)
								}
							>
								{ __( 'Use Claude with your WordPress.com sites' ) }
							</Link>
						}
						renderButton={ ( props ) => <ClaudeLogin { ...props } redirectUri={ redirectUri } /> }
					/>
				) }
				<ChatGPTLoginItem redirectUri={ redirectUri } />
				<SocialLoginItem
					service="GitHub"
					decoration={ GitHubIcon }
					hasMonochromeIcon
					renderButton={ ( props ) => <GitHubLogin { ...props } redirectUri={ redirectUri } /> }
				/>

				{ config.isEnabled( 'sign-in-with-paypal' ) && (
					<SocialLoginItem
						service="PayPal"
						decoration={ PayPalIcon }
						renderButton={ ( props ) => <PayPalLogin { ...props } redirectUri={ redirectUri } /> }
					/>
				) }
			</ActionList>
		</PageLayout>
	);
}
