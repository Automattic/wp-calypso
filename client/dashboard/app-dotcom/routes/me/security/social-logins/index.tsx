import { connectSocialUserMutation, disconnectSocialUserMutation } from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { useMutation } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { Icon } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { useState } from 'react';
import AppleLogin from '../../../../../account/social-logins/components/apple-login';
import GitHubLogin from '../../../../../account/social-logins/components/github-login';
import GoogleLogin from '../../../../../account/social-logins/components/google-login';
import PayPalLogin from '../../../../../account/social-logins/components/paypal-login';
import { useAnalytics } from '../../../../../app/analytics';
import { useAuth } from '../../../../../app/auth';
import Breadcrumbs from '../../../../../app/breadcrumbs';
import { securitySocialLoginsRoute } from '../../../../../app/router/me';
import { withSnackbar } from '../../../../../app/snackbars/with-snackbar';
import { ActionList } from '../../../../../components/action-list';
import ConfirmModal from '../../../../../components/confirm-modal';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import SVGIcon from '../../../../../components/svg-icon';
import AppleIcon from '../../../../../images/apple-logo.svg';
import GitHubIcon from '../../../../../images/github-logo.svg';
import GoogleIcon from '../../../../../images/google-logo.svg';
import PayPalIcon from '../../../../../images/paypal-logo.svg';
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
	renderButton,
}: {
	service: string;
	decoration: string;
	hasMonochromeIcon?: boolean;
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
			error: __( 'Failed to disconnect social login.' ),
		} )
	);
	const { mutate: connectSocialUser, isPending: isConnectingSocialUser } = useMutation(
		withSnackbar( connectSocialUserMutation(), {
			success: sprintf(
				/* translators: %s is the name of the social login */
				__( '%s login connected.' ),
				service
			),
			error: __( 'Failed to connect social login.' ),
		} )
	);

	const [ isRemoveDialogOpen, setIsRemoveDialogOpen ] = useState( false );

	const lowerCaseService = service.toLowerCase();

	const socialLoginConnection = user.social_login_connections?.find(
		( connection: SocialLoginConnection ) => connection.service === lowerCaseService
	);
	const isConnected = !! socialLoginConnection;

	const responseHandler = ( data: ConnectSocialUserArgs ) => {
		// Redirect to remove the query args
		router.navigate( {
			to: securitySocialLoginsRoute.fullPath,
		} );
		connectSocialUser( data );
	};

	const disconnectSocialLogin = () => {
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
				description={ socialLoginConnection?.service_user_email }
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
						recordTracksEvent( 'calypso_dashboard_security_social_logins_disconnect_dialog_open' );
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

export default function SecuritySocialLogins() {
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
				<SocialLoginItem
					service="GitHub"
					decoration={ GitHubIcon }
					hasMonochromeIcon
					renderButton={ ( { isConnected, responseHandler, handleDisconnect, isLoading } ) => (
						<GitHubLogin
							isConnected={ isConnected }
							responseHandler={ responseHandler }
							redirectUri={ redirectUri }
							handleDisconnect={ handleDisconnect }
							isLoading={ isLoading }
						/>
					) }
				/>

				{ config.isEnabled( 'sign-in-with-paypal' ) && (
					<SocialLoginItem
						service="PayPal"
						decoration={ PayPalIcon }
						renderButton={ ( { isConnected, responseHandler, handleDisconnect, isLoading } ) => (
							<PayPalLogin
								isConnected={ isConnected }
								responseHandler={ responseHandler }
								redirectUri={ redirectUri }
								handleDisconnect={ handleDisconnect }
								isLoading={ isLoading }
							/>
						) }
					/>
				) }
			</ActionList>
		</PageLayout>
	);
}
