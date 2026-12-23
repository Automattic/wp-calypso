import config from '@automattic/calypso-config';
import {
	getStoredClaudeConnectorRedirect,
	isClaudeConnectorAuthorizeUrl,
} from 'calypso/blocks/login/utils/claude-connector';
import { isFocusedSocialLinkingService } from 'calypso/blocks/login/utils/focused-social-linking';
import { getClaudeConnectReturn } from 'calypso/blocks/login/utils/pending-claude-connect';
import { peekSocialLinkRedirect } from 'calypso/blocks/login/utils/social-link-redirect';
import {
	getMcpOAuthAttempt,
	getUnambiguousParams,
	readMcpOAuthAttempt,
	type McpOAuthAttempt,
} from 'calypso/lib/login/mcp-oauth-attempt';
import { getCurrentUser } from 'calypso/state/current-user/selectors';
import {
	getChatGPTConnectorContext,
	getChatGPTDestinationAttempt,
	isConnectorRedirect,
} from './chatgpt-connector/storage';
import type { Context } from '@automattic/calypso-router';

// Each ROUTE_SET has its own query object. Keep only the bounded projection, outside
// Redux, so a later login cannot inherit a previous page's redirect or callback.
const attempts = new WeakMap< object, McpOAuthAttempt >();

export function getMcpOAuthLoginAttempt( query: unknown ) {
	return query && typeof query === 'object' ? readMcpOAuthAttempt( attempts.get( query ) ) : null;
}

function forDestination( redirectTo: string, service?: string ) {
	// Stepper uses its own user-step URL as the destination for a login bounce.
	if ( /^https:\/\/wordpress\.com\/setup\/[\w-]+\/user\/?\?[^\s#]+$/.test( redirectTo ) ) {
		const params = getUnambiguousParams( new URL( redirectTo ).search );
		if ( ! params || params.has( 'oauth2_redirect' ) ) {
			return null;
		}
		redirectTo = params.get( 'redirect_to' ) ?? '';
	}
	if ( ! isConnectorRedirect( redirectTo ) ) {
		return getMcpOAuthAttempt( redirectTo );
	}
	return service
		? ( getChatGPTConnectorContext( service, redirectTo )?.attempt ?? null )
		: getChatGPTDestinationAttempt( redirectTo );
}

function isProviderReturn( search: URLSearchParams, service: string ) {
	return (
		search.get( 'service' ) === service &&
		search.has( 'code' ) !== search.has( 'error' ) &&
		Boolean( search.get( 'code' ) ) !== Boolean( search.get( 'error' ) )
	);
}

/** Read at entry to the signup user step, before its provider handler consumes the redirect. */
export function getMcpOAuthSignupAttempt( querystring: string ) {
	try {
		const search = getUnambiguousParams( querystring );
		if ( ! search || search.has( 'oauth2_redirect' ) ) {
			return null;
		}
		const service = search.get( 'service' );
		if ( search.has( 'code' ) || search.has( 'error' ) ) {
			if (
				! service ||
				! [ 'google', 'apple', 'github', 'paypal', 'claude', 'chatgpt' ].includes( service ) ||
				! isProviderReturn( search, service )
			) {
				return null;
			}
			const stored = window.sessionStorage.getItem( 'signup_redirect_to' );
			if ( stored ) {
				return isConnectorRedirect( stored )
					? ( getChatGPTConnectorContext( service, stored, 'signup' )?.attempt ?? null )
					: forDestination( stored, service );
			}
			return forDestination( search.get( 'redirect_to' ) ?? '', service );
		}
		return forDestination( search.get( 'redirect_to' ) ?? '' );
	} catch {
		return null;
	}
}

function forSocialLink( service: string ) {
	if ( service === 'claude' ) {
		return getMcpOAuthAttempt( getStoredClaudeConnectorRedirect() );
	}
	const connector = getChatGPTConnectorContext( 'chatgpt' );
	return connector ? connector.attempt : getMcpOAuthAttempt( peekSocialLinkRedirect( service ) );
}

// Mirror handleSocialLogin's destination order before it spends the return records.
// A destination without an attempt must not fall through to a different destination.
function forCallback( service: string, linkService?: string ) {
	if ( service !== 'chatgpt' ) {
		const connector = getChatGPTConnectorContext( service );
		if ( connector ) {
			return connector.attempt;
		}
	}
	const redirect = window.sessionStorage.getItem( 'login_redirect_to' );
	const isClaude = service === 'claude' && config.isEnabled( 'sign-in-with-claude' );
	// A Claude signup clears any abandoned connector login before resolving.
	if (
		isClaude &&
		window.sessionStorage.getItem( 'signup_redirect_to' ) &&
		isClaudeConnectorAuthorizeUrl( redirect )
	) {
		return null;
	}
	if ( redirect ) {
		return forDestination( redirect, service );
	}
	if ( isClaude ) {
		const claude = getStoredClaudeConnectorRedirect();
		if ( claude ) {
			return getMcpOAuthAttempt( claude );
		}
	}
	if ( isFocusedSocialLinkingService( linkService ) ) {
		return forSocialLink( linkService );
	}
	return service === 'chatgpt' && config.isEnabled( 'sign-in-with-chatgpt' )
		? forSocialLink( service )
		: null;
}

function resolveLoginAttempt( { querystring, query, params, pathname, store, state }: Context ) {
	const search = getUnambiguousParams( querystring );
	if ( ! search || search.has( 'oauth2_redirect' ) ) {
		return null;
	}
	const service = params.socialService;
	if (
		service &&
		( ! pathname.startsWith( '/log-in/' + service + '/callback' ) ||
			! isProviderReturn( search, service ) )
	) {
		return null;
	}
	if ( service === 'claude' && getCurrentUser( store.getState() ) ) {
		// The second trip connects Claude to an already signed-in account. It
		// returns only to the destination saved by awaitClaudeConnectReturn.
		const pending = getClaudeConnectReturn( { clearInvalid: false } );
		return getMcpOAuthAttempt( pending?.redirectTo );
	}
	if ( search.has( 'redirect_to' ) ) {
		if ( ! service && ( search.has( 'code' ) || search.has( 'error' ) ) ) {
			return null;
		}
		return search.get( 'redirect_to' ) === query.redirect_to
			? forDestination( query.redirect_to, service )
			: null;
	}
	if ( /^\/log-in\/link\/use(?:\/|$)/.test( pathname ) ) {
		// magicLoginUse moves the original query into history state with page.replace.
		return ! querystring ? getMcpOAuthLoginAttempt( state ) : null;
	}
	const { login, route } = store.getState();
	const link = login?.socialAccountLink;
	if ( service ) {
		if ( login?.redirectTo?.original || route?.query?.initial !== query ) {
			return null;
		}
		return forCallback(
			service,
			link?.isLinking && link.email ? link.authInfo?.service : undefined
		);
	}
	// Login omits redirect_to on these in-page transitions. Require an active
	// challenge as well as the immediately preceding page's attempt.
	if (
		( params.twoFactorAuthType && login?.twoFactorAuth ) ||
		( params.flow === 'social-connect' && link?.isLinking ) ||
		( pathname.startsWith( '/log-in/link' ) &&
			( login?.magicLogin?.isFetchingEmail || login?.magicLogin?.requestEmailSuccess ) )
	) {
		return getMcpOAuthLoginAttempt( route?.query?.previous );
	}
	return null;
}

export function captureMcpOAuthLogin( context: Context ) {
	if ( context.isServerSide ) {
		return;
	}
	try {
		const attempt = resolveLoginAttempt( context );
		if ( attempt ) {
			attempts.set( context.query, attempt );
		}
	} catch {
		// A blocked storage read or unusable hint must never interrupt login.
	}
}
