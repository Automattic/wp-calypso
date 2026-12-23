import { browserLocation } from '@automattic/calypso-url';
import { __ } from '@wordpress/i18n';
import FormattedHeader from 'calypso/components/formatted-header';
import Main from 'calypso/components/main';
import { getRedirectLoginStartUrl } from 'calypso/components/social-buttons/redirect-login-button';
import { getRedirectUri } from 'calypso/components/social-buttons/utils';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';
import { startConnectorLogin } from './redirect';
import {
	captureChatGPTConnectorAttempt,
	getConnectorEntryAttempt,
	getConnectorRequest,
} from './storage';

export default function chatGPTConnector( context, next ) {
	if ( context.isServerSide ) {
		return next();
	}

	const state = context.store.getState();
	const request = getConnectorRequest( window.location.search );
	const captured = context.initialConnector ?? captureChatGPTConnectorAttempt();
	if ( request && isUserLoggedIn( state ) ) {
		// The consent screen names the account and lets the user switch or cancel.
		browserLocation.replace( request.redirectTo );
		return;
	}

	if ( request ) {
		request.attempt = getConnectorEntryAttempt( request, captured );
		const start = getRedirectLoginStartUrl( 'chatgpt', getRedirectUri( 'chatgpt', state, true ) );
		if ( startConnectorLogin( request, start ) ) {
			return;
		}
	}

	context.primary = (
		<Main>
			<FormattedHeader headerText={ __( 'Please restart the connection from ChatGPT.' ) } />
		</Main>
	);
	next();
}
