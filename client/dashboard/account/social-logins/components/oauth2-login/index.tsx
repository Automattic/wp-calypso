import { postLoginRequestMutation } from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { browserLocation } from '@automattic/calypso-url';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { addQueryArgs, getQueryArg } from '@wordpress/url';
import { MouseEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { useAuth } from '../../../../app/auth';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import ConfirmModal from '../../../../components/confirm-modal';
import { useChatGPTSettingsCallback } from '../../callback';
import { OAUTH2_SERVICES, type OAuth2Service } from '../../oauth2-services';
import type { SocialLoginButtonProps } from '../../types';
import type { ConnectSocialUserArgs } from '@automattic/api-core';

type OAuth2LoginProps = SocialLoginButtonProps & {
	service: OAuth2Service;
	blockDisconnect?: boolean;
};

// wp-login.php failures reject with the raw JSON response body as the error message.
const getServerMessage = ( error: Error, codes: readonly string[] = [] ) => {
	try {
		const { code, message } = JSON.parse( error.message ).data.errors[ 0 ];
		return codes.includes( code ) && typeof message === 'string' ? message : '';
	} catch {
		return '';
	}
};

// This component supports typical OAuth2 Social Login.
// It is used only in the Security page for now to connect and disconnect OAuth2 accounts.
// This common component was extracted from ../github-login, so check that file's history if you need to.
export default function OAuth2Login( {
	service,
	isConnected,
	responseHandler,
	redirectUri,
	handleDisconnect,
	isLoading,
	blockDisconnect,
}: OAuth2LoginProps ) {
	const { label, startUrl, startArgs, serverMessageErrorCodes } = OAUTH2_SERVICES[ service ];
	const { recordTracksEvent } = useAnalytics();

	const { createErrorNotice } = useDispatch( noticesStore );

	const errorMessage = sprintf(
		// Translators: %(service)s is the name of a third-party authentication provider, e.g. "Google", "Facebook", "Apple" ...
		__( 'Something went wrong when trying to connect with %(service)s. Please try again.' ),
		{
			service: label,
		}
	);

	const { mutate: postLoginRequest } = useMutation(
		withSnackbar( postLoginRequestMutation(), {
			error: ( error ) => getServerMessage( error, serverMessageErrorCodes ) || errorMessage,
		} )
	);

	const { user } = useAuth();
	const callback = useChatGPTSettingsCallback( service === 'chatgpt' );
	const code =
		callback?.code ?? ( ( getQueryArg( window.location.search, 'code' ) || '' ) as string );
	const state =
		callback?.state ?? ( ( getQueryArg( window.location.search, 'state' ) || '' ) as string );
	const requestService = callback
		? 'chatgpt'
		: ( ( getQueryArg( window.location.search, 'service' ) || '' ) as string );
	const error =
		callback?.error ?? ( ( getQueryArg( window.location.search, 'error' ) || '' ) as string );

	const [ pendingGrant, setPendingGrant ] = useState< string >();
	const handledCode = useRef< string >( isConnected ? code : undefined );
	const [ showLoading, setShowLoading ] = useState< boolean >( false );

	const handleError = useCallback( () => {
		createErrorNotice( errorMessage, {
			type: 'snackbar',
		} );
	}, [ createErrorNotice, errorMessage ] );

	const exchangeCodeForToken = useCallback(
		async ( auth_code: string, auth_state: string ) => {
			postLoginRequest(
				{
					action: 'exchange-social-auth-code',
					bodyObj: {
						service,
						auth_code,
						state: auth_state,
						client_id: config( 'wpcom_signup_id' ),
						client_secret: config( 'wpcom_signup_key' ),
					},
				},
				{
					onSuccess: ( response ) => {
						const { access_token } = ( response?.body?.data ?? {} ) as ConnectSocialUserArgs;
						if ( service === 'chatgpt' ) {
							if ( access_token ) {
								setPendingGrant( access_token );
							} else {
								handleError();
							}
							return;
						}
						responseHandler( { access_token, service } );
					},
					onSettled: () => {
						setShowLoading( false );
					},
				}
			);
		},
		[ responseHandler, service, postLoginRequest, handleError ]
	);

	useEffect( () => {
		if ( code && requestService === service && ! isConnected ) {
			if ( service === 'chatgpt' ) {
				if ( error || handledCode.current === code ) {
					return;
				}
				handledCode.current = code;
				if ( ! state ) {
					handleError();
					return;
				}
			}
			setShowLoading( true );
			exchangeCodeForToken( code, state );
		}
	}, [
		code,
		state,
		requestService,
		service,
		isConnected,
		exchangeCodeForToken,
		error,
		handleError,
	] );

	useEffect( () => {
		if ( requestService === service && error ) {
			handleError();
		}
	}, [ error, requestService, service, handleError ] );

	const stripQueryString = ( url: string ) => {
		const urlParts = url.split( '?' );
		return urlParts[ 0 ];
	};

	const handleClick = ( e: MouseEvent< HTMLButtonElement > ) => {
		e.preventDefault();
		setShowLoading( true );
		recordTracksEvent( 'calypso_dashboard_security_social_logins_' + service + '_login_click' );

		browserLocation.assign(
			addQueryArgs( startUrl, {
				redirect_uri: stripQueryString( redirectUri ?? '' ),
				...startArgs,
				ux_mode: 'redirect',
			} )
		);
	};

	return (
		<>
			<Button
				onClick={ isConnected ? handleDisconnect : handleClick }
				variant={ isConnected ? 'secondary' : 'primary' }
				{ ...( service === 'chatgpt' && ! isConnected && { 'data-oai-siwc-button': '' } ) }
				size="compact"
				isBusy={ isLoading || showLoading }
				disabled={ isLoading || showLoading || blockDisconnect }
			>
				{ isConnected ? __( 'Disconnect' ) : __( 'Connect' ) }
			</Button>
			{ pendingGrant && ! isConnected && (
				<ConfirmModal
					isOpen
					confirmButtonProps={ { label: __( 'Connect ChatGPT' ) } }
					onCancel={ () => setPendingGrant( undefined ) }
					onConfirm={ () => {
						setPendingGrant( undefined );
						responseHandler( { service, access_token: pendingGrant } );
					} }
				>
					{ sprintf(
						/* translators: %s is the current WordPress.com username. */
						__(
							'Use ChatGPT to log in to WordPress.com as %s? This won’t give ChatGPT access to your sites.'
						),
						user.username
					) }
				</ConfirmModal>
			) }
		</>
	);
}
