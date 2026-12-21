import { browserLocation } from '@automattic/calypso-url';
import { __ } from '@wordpress/i18n';
import { useState } from 'react';
import FormattedHeader from 'calypso/components/formatted-header';
import Main from 'calypso/components/main';
import { getRedirectLoginStartUrl } from 'calypso/components/social-buttons/redirect-login-button';
import { getRedirectUri } from 'calypso/components/social-buttons/utils';
import { login } from 'calypso/lib/paths/login';
import { redirectToLogout } from 'calypso/state/current-user/actions';
import { getCurrentUserName, isUserLoggedIn } from 'calypso/state/current-user/selectors';
import AccountChoice from './account-choice';
import { cancelChatGPTConnector, prepareConnectorLogin, startConnectorLogin } from './redirect';
import { getConnectorRequest } from './storage';

function ConnectorLogin( { request, username, store } ) {
	const [ switchFailed, setSwitchFailed ] = useState( false );

	if ( ! request || ! username || switchFailed ) {
		return <FormattedHeader headerText={ __( 'Please restart the connection from ChatGPT.' ) } />;
	}

	return (
		<AccountChoice
			username={ username }
			onContinue={ () => browserLocation.replace( request.redirectTo ) }
			onSwitch={ () => {
				if ( ! prepareConnectorLogin( request ) ) {
					setSwitchFailed( true );
					return;
				}
				const loginUrl = window.location.origin + login( { redirectTo: request.redirectTo } );
				store.dispatch( redirectToLogout( loginUrl ) );
			} }
			onCancel={ () => cancelChatGPTConnector( request.redirectTo ) }
		/>
	);
}

export default function chatGPTConnector( context, next ) {
	if ( context.isServerSide ) {
		return next();
	}

	const { store } = context;
	const state = store.getState();
	const request = getConnectorRequest( window.location.search );
	const loggedIn = isUserLoggedIn( state );
	if ( request && ! loggedIn ) {
		const start = getRedirectLoginStartUrl( 'chatgpt', getRedirectUri( 'chatgpt', state, true ) );
		if ( startConnectorLogin( request, start ) ) {
			return;
		}
	}

	const username = loggedIn && getCurrentUserName( state );
	if ( request && loggedIn ) {
		window.history.replaceState(
			{ ...window.history.state, path: window.location.pathname },
			'',
			window.location.pathname
		);
	}
	context.primary = (
		<Main>
			<ConnectorLogin
				key={ request?.resume }
				request={ request }
				username={ username }
				store={ store }
			/>
		</Main>
	);
	next();
}
