import config from '@automattic/calypso-config';
import { browserLocation } from '@automattic/calypso-url';
import { clearPendingClaudeConnect } from 'calypso/blocks/login/utils/pending-claude-connect';
import { clearPendingSocialLink } from 'calypso/blocks/login/utils/pending-social-link';
import { clearSocialLinkRedirect } from 'calypso/blocks/login/utils/social-link-redirect';
import { recordMcpOAuthStep } from 'calypso/lib/login/mcp-oauth-step';
import {
	getChatGPTConnectorRedirect,
	isConnectorRedirect,
	saveChatGPTConnectorRedirect,
	withChatGPTConnector,
	type ConnectorRequest,
} from './storage';

function prepareConnectorLogin( request: ConnectorRequest ) {
	try {
		clearPendingSocialLink();
		clearPendingClaudeConnect();
		window.sessionStorage.removeItem( 'signup_redirect_to' );
		window.sessionStorage.removeItem( 'login_redirect_to' );
		saveChatGPTConnectorRedirect( request );
		return true;
	} catch {
		return false;
	}
}

let starting: string | undefined;

function resetOnRestore( event: PageTransitionEvent ) {
	if ( event.persisted ) {
		starting = undefined;
		window.removeEventListener( 'pageshow', resetOnRestore );
	}
}

export function startConnectorLogin( request: ConnectorRequest, startUrl: string ) {
	if ( ! startUrl ) {
		return false;
	}
	if ( starting === request.resume ) {
		return true;
	}
	if ( ! prepareConnectorLogin( request ) ) {
		return false;
	}
	starting = request.resume;
	window.addEventListener( 'pageshow', resetOnRestore );
	recordMcpOAuthStep( request.attempt, {
		step: 'provider_handoff',
		result: 'started',
		method: 'chatgpt',
		entry: 'auto',
	} );
	browserLocation.replace( withChatGPTConnector( startUrl, request.redirectTo ) );
	return true;
}

export function cancelChatGPTConnector( redirectTo = getChatGPTConnectorRedirect() ) {
	if ( ! config.isEnabled( 'sign-in-with-chatgpt' ) || ! isConnectorRedirect( redirectTo ) ) {
		return false;
	}
	if ( getChatGPTConnectorRedirect() === redirectTo ) {
		clearSocialLinkRedirect();
	}
	browserLocation.replace( redirectTo + '&decline=1' );
	return true;
}
