import { browserLocation } from '@automattic/calypso-url';
import { keepRedirectInBrowser } from 'calypso/lib/login/keep-redirect-in-browser';
import { recordMcpOAuthStep } from 'calypso/lib/login/mcp-oauth-step';
import { clearStore, getStoredUserId } from 'calypso/lib/user/store';
import { matchMcpOAuthLoginAttempt } from 'calypso/login/mcp-oauth-context';
import { recordTracksEventWithClientId as recordTracksEvent } from 'calypso/state/analytics/actions';
import { getRedirectToSanitized, isTwoFactorEnabled } from 'calypso/state/login/selectors';
import getCurrentQueryArguments from 'calypso/state/selectors/get-current-query-arguments';
import type { McpOAuthAttempt } from 'calypso/lib/login/mcp-oauth-attempt';
import type { CalypsoDispatch } from 'calypso/state/types';

/**
 * @param tracksEventArgs Extra properties for the login success event.
 * @param nextUrl         Where to go instead of the login's own redirect.
 * @param mcpOAuthAttempt The MCP OAuth attempt this login began on, for analytics only. Without it no
 *                        attempt is credited, because the page that is open now may be a newer login.
 */
export const rebootAfterLogin =
	(
		tracksEventArgs: Record< string, unknown >,
		nextUrl?: string,
		mcpOAuthAttempt?: McpOAuthAttempt | null
	) =>
	async ( dispatch: CalypsoDispatch, getState: () => Record< string, unknown > ) => {
		dispatch(
			recordTracksEvent( 'calypso_login_success', {
				two_factor_enabled: isTwoFactorEnabled( getState() ),
				...tracksEventArgs,
			} )
		);
		if ( ! nextUrl ) {
			const attempt = matchMcpOAuthLoginAttempt(
				mcpOAuthAttempt,
				getCurrentQueryArguments( getState() )
			);
			recordMcpOAuthStep( attempt, { step: 'signed_in', result: 'success' } );
		}

		// The login app's store has no sites state, so the landing resolver can't run here.
		const url = nextUrl || getRedirectToSanitized( getState() ) || '/home';

		// user ID is persisted in localstorage
		// therefore we need to reset it before we redirect, otherwise we'll get
		// mixed data from old and new user
		if ( getStoredUserId() ) {
			await clearStore();
		}

		// We want to differentiate users going to `/oauth2/authorize` that are coming from
		// the login flow by setting the `login_flow` query parameter. The other case would be
		// users going directly to `/oauth2/authorize` because they're already logged in WPCOM.
		if ( url.startsWith( 'https://public-api.wordpress.com/oauth2/authorize' ) ) {
			const newUrl = new URL( url );
			newUrl.searchParams.append( 'login_flow', 'true' );
			browserLocation.assign( newUrl.toString() );
			return;
		}

		browserLocation.assign( keepRedirectInBrowser( url ) );
	};
