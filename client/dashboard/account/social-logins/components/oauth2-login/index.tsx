import { postLoginRequestMutation } from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { browserLocation } from '@automattic/calypso-url';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { addQueryArgs, getQueryArg } from '@wordpress/url';
import { MouseEvent, useCallback, useEffect, useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { OAUTH2_SERVICES, type OAuth2Service } from '../../oauth2-services';
import type { SocialLoginButtonProps } from '../../types';
import type { ConnectSocialUserArgs } from '@automattic/api-core';

type OAuth2LoginProps = SocialLoginButtonProps & {
	service: OAuth2Service;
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

	const code = ( getQueryArg( window.location.search, 'code' ) || '' ) as string;
	const state = ( getQueryArg( window.location.search, 'state' ) || '' ) as string;
	const requestService = ( getQueryArg( window.location.search, 'service' ) || '' ) as string;
	const error = ( getQueryArg( window.location.search, 'error' ) || '' ) as string;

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
						const { access_token } = response?.body?.data as ConnectSocialUserArgs;
						responseHandler( { access_token, service } );
					},
					onSettled: () => {
						setShowLoading( false );
					},
				}
			);
		},
		[ responseHandler, service, postLoginRequest ]
	);

	useEffect( () => {
		if ( code && requestService === service && ! isConnected ) {
			setShowLoading( true );
			exchangeCodeForToken( code, state );
		}
	}, [ code, state, requestService, service, isConnected, exchangeCodeForToken ] );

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
		<Button
			onClick={ isConnected ? handleDisconnect : handleClick }
			variant={ isConnected ? 'secondary' : 'primary' }
			size="compact"
			isBusy={ isLoading || showLoading }
			disabled={ isLoading || showLoading }
		>
			{ isConnected ? __( 'Disconnect' ) : __( 'Connect' ) }
		</Button>
	);
}
