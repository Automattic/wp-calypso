import config from '@automattic/calypso-config';
import page from '@automattic/calypso-router';
import { getUrlParts } from '@automattic/calypso-url';
import { setUpPendingSocialLink } from 'calypso/blocks/login/utils/pending-social-link';
import { takeSocialConnectHandoff } from 'calypso/lib/login/social-connect-handoff-storage';
import { isGravPoweredOAuth2Client } from 'calypso/lib/oauth2-clients';
import { DesktopLoginStart, DesktopLoginFinalize } from 'calypso/login/desktop-login';
import { consumeDesktopLoginState } from 'calypso/login/desktop-login/state';
import { SOCIAL_HANDOFF_CONNECT_ACCOUNT } from 'calypso/state/action-types';
import { isUserLoggedIn, getCurrentUserLocale } from 'calypso/state/current-user/selectors';
import { fetchOAuth2ClientData } from 'calypso/state/oauth2-clients/actions';
import { getOAuth2Client } from 'calypso/state/oauth2-clients/selectors';
import { getConnectionFlowFromRedirectTo } from './connection-flow';
import { LocalizedMagicLogin } from './magic-login';
import HandleEmailedLinkForm from './magic-login/handle-emailed-link-form';
import HandleEmailedLinkFormJetpackConnect from './magic-login/handle-emailed-link-form-jetpack-connect';
import { captureMcpOAuthLogin } from './mcp-oauth-context';
import QrCodeLoginPage from './qr-code-login-page';
import { isConfirmSubscriptionRedirect } from './redirect-logged-in/confirm-subscription';
import WPLogin from './wp-login';

const enhanceContextWithLogin = ( context ) => {
	const {
		params: { flow, isJetpack, socialService, twoFactorAuthType, action },
		path,
		query,
		isServerSide,
	} = context;

	// Brings back a focused social link (Claude) that a login through another site (Apple, GitHub)
	// took out of the page. Runs before the handoff below, so that a handed-off link is stored too.
	if ( ! isServerSide ) {
		setUpPendingSocialLink( context.store, path );
	}

	// Process a social login handoff from /start/user.
	const handoff = isServerSide ? null : takeSocialConnectHandoff();
	if ( handoff ) {
		const { email, ...authInfo } = handoff;
		context.store.dispatch( { type: SOCIAL_HANDOFF_CONNECT_ACCOUNT, email, authInfo } );
	}

	const previousHash = context.state || {};
	const { client_id, user_email, user_name, id_token, state } = previousHash;
	const currentState = context.store.getState();
	captureMcpOAuthLogin( context );
	const socialServiceResponse = client_id
		? { client_id, user_email, user_name, id_token, state }
		: null;
	const clientId = query?.client_id;
	const oauth2ClientId = query?.oauth2_client_id;
	const oauth2Client = getOAuth2Client( currentState, Number( clientId || oauth2ClientId ) ) || {};
	const isGravPoweredClient = isGravPoweredOAuth2Client( oauth2Client );
	const isJetpackLogin = isJetpack === 'jetpack';

	context.primary = (
		<WPLogin
			action={ action }
			isJetpack={ isJetpackLogin }
			isGravPoweredClient={ isGravPoweredClient }
			path={ path }
			twoFactorAuthType={ twoFactorAuthType }
			socialService={ socialService }
			socialServiceResponse={ socialServiceResponse }
			socialConnect={ flow === 'social-connect' }
			domain={ ( query && query.domain ) || null }
			fromSite={ ( query && query.site ) || null }
			signupUrl={ ( query && query.signup_url ) || null }
		/>
	);
};

export async function login( context, next ) {
	const {
		query: { client_id, redirect_to },
	} = context;

	// Remove id_token from the address bar and push social connect args into the state instead
	if ( context.hash && context.hash.client_id ) {
		page.replace( context.path, context.hash );

		return;
	}

	if ( client_id ) {
		if ( ! redirect_to ) {
			const error = new Error( 'The `redirect_to` query parameter is missing.' );
			error.status = 401;
			return next( error );
		}

		const { searchParams: redirectParams } = getUrlParts( redirect_to );
		const back = redirectParams.get( 'back' );

		const redirectClientId =
			redirectParams.get( 'client_id' ) ||
			// If the client_id is not in the redirect_to URL, check the back URL. This is for the case where the client_id is passed in the back parameter of remote login link when proxy is enabled. See: https://github.com/Automattic/wp-calypso/issues/52940
			( back ? getUrlParts( back ).searchParams.get( 'client_id' ) : null );

		if ( client_id !== redirectClientId ) {
			const error = new Error(
				'The `redirect_to` query parameter is invalid with the given `client_id`.'
			);
			error.status = 401;
			return next( error );
		}

		const OAuth2Client = getOAuth2Client( context.store.getState(), client_id );
		if ( ! OAuth2Client ) {
			// Only fetch the OAuth2 client data if it's not already in the store. This is to avoid unnecessary requests and re-renders.
			try {
				await context.store.dispatch( fetchOAuth2ClientData( client_id ) );
			} catch ( error ) {
				return next( error );
			}
		}
	}

	enhanceContextWithLogin( context );

	next();
}

export function desktopLogin( context, next ) {
	context.primary = <DesktopLoginStart />;
	next();
}

export function desktopLoginFinalize( context, next ) {
	// The login state lives in the browser, so it is only checked there.
	if ( context.isServerSide ) {
		return next();
	}

	const { hash } = context;
	// Only finish a login in the Desktop app, and when a `state` comes back, only if it matches
	// the one stored when the login started. Desktop app releases from before the app sent
	// a `state` return none, so a missing one is still accepted.
	const isExpectedState = consumeDesktopLoginState( hash?.state ) || ! hash?.state;
	const isExpectedLogin = !! window.electron && isExpectedState;
	const error = hash?.error ?? ( isExpectedLogin ? undefined : 'Unexpected login state' );
	context.primary = (
		<DesktopLoginFinalize error={ error } accessToken={ error ? undefined : hash?.access_token } />
	);
	next();
}

export async function magicLogin( context, next ) {
	const {
		path,
		query: { gravatar_flow, client_id, redirect_to },
	} = context;

	if ( isUserLoggedIn( context.store.getState() ) ) {
		return login( context, next );
	}

	// For Gravatar-related OAuth2 clients, check the necessary URL parameters and fetch the client data if needed.
	if ( gravatar_flow ) {
		if ( ! client_id ) {
			const error = new Error( 'The `client_id` query parameter is missing.' );
			error.status = 401;
			return next( error );
		}

		if ( ! redirect_to ) {
			const error = new Error( 'The `redirect_to` query parameter is missing.' );
			error.status = 401;
			return next( error );
		}

		const oauth2Client = getOAuth2Client( context.store.getState(), client_id );
		// Only fetch the data if it's not already in the store. This is to avoid unnecessary requests and re-renders.
		if ( ! oauth2Client ) {
			try {
				await context.store.dispatch( fetchOAuth2ClientData( client_id ) );
			} catch ( error ) {
				return next( error );
			}
		}
	}

	captureMcpOAuthLogin( context );
	context.primary = <LocalizedMagicLogin path={ path } />;

	next();
}

export function qrCodeLogin( context, next ) {
	const { redirect_to } = context.query;

	// Check if this is a Jetpack login flow based on the URL path
	const isJetpack = context.path.includes( '/jetpack' );

	context.primary = (
		<QrCodeLoginPage
			locale={ context.params.lang }
			redirectTo={ redirect_to }
			isJetpack={ isJetpack }
		/>
	);

	next();
}

function getHandleEmailedLinkFormComponent( flow ) {
	if ( flow === 'jetpack' ) {
		return HandleEmailedLinkFormJetpackConnect;
	}
	return HandleEmailedLinkForm;
}

export function magicLoginUse( context, next ) {
	captureMcpOAuthLogin( context );
	/**
	 * Pull the query arguments out of the URL & into the state.
	 * It unclutters the address bar & will keep tokens out of tracking pixels.
	 */
	if ( context.querystring ) {
		page.replace( context.pathname, context.query );

		return;
	}

	const previousQuery = context.state || {};

	const { client_id, redirect_to, path, token, transition: isTransition } = previousQuery;
	// A whitespace-only address would pass the forms' missing-email check and be sent to the server.
	const email = typeof previousQuery.email === 'string' ? previousQuery.email.trim() : undefined;

	let activate = '';
	try {
		const params = new URLSearchParams( new URL( redirect_to ).search );
		activate = params.get( 'activate' );
	} catch ( e ) {
		// redirect_to isn't always given, the URL constructor will throw in this case
	}
	const transition = isTransition === 'true';
	const isJetpack = context.path.includes( '/jetpack' );
	const isSubscriptionConfirmation = ! isJetpack && isConfirmSubscriptionRedirect( redirect_to );

	const flow =
		! isSubscriptionConfirmation &&
		( redirect_to?.includes( 'jetpack/connect' ) || path?.includes( 'jetpack/link/use' ) )
			? 'jetpack'
			: null;

	const PrimaryComponent = getHandleEmailedLinkFormComponent( flow );

	context.primary = (
		<PrimaryComponent
			clientId={ client_id }
			emailAddress={ email }
			token={ token }
			redirectTo={ redirect_to }
			transition={ transition }
			activate={ activate }
			isJetpack={ isJetpack }
		/>
	);

	next();
}

export function redirectDefaultLocale( context, next ) {
	// Do not redirect if it's server side
	if ( context.isServerSide ) {
		return next();
	}
	// Only handle simple routes
	if ( context.pathname !== '/log-in/en' && context.pathname !== '/log-in/jetpack/en' ) {
		if ( ! isUserLoggedIn( context.store.getState() ) && ! context.params.lang ) {
			context.params.lang = config( 'i18n_default_locale_slug' );
		}
		return next();
	}

	// Do not redirect if user bootrapping is disabled
	if (
		! isUserLoggedIn( context.store.getState() ) &&
		! config.isEnabled( 'wpcom-user-bootstrap' )
	) {
		return next();
	}

	// Do not redirect if user is logged in and the locale is different than english
	// so we force the page to display in english
	const currentUserLocale = getCurrentUserLocale( context.store.getState() );
	if ( currentUserLocale && currentUserLocale !== 'en' ) {
		return next();
	}

	if ( context.params.isJetpack === 'jetpack' ) {
		page.redirect( '/log-in/jetpack' );
	} else {
		page.redirect( '/log-in' );
	}
}

export function redirectJetpack( context, next ) {
	const { isJetpack } = context.params;
	const { redirect_to } = context.query;

	const isUserComingFromPricingPage =
		redirect_to?.includes( 'source=jetpack-plans' ) ||
		redirect_to?.includes( 'source=jetpack-connect-plans' );
	const { connectorFrom } = getConnectionFlowFromRedirectTo( redirect_to, context.query );
	const isUserComingFromMigrationPlugin = connectorFrom?.startsWith( 'wpcom-migration' );

	/**
	 * Send arrivals from the jetpack connect process or jetpack's pricing page
	 * (when site user email matches a wpcom account) to the jetpack branded login.
	 *
	 * A direct redirect to /log-in/jetpack is not currently done at jetpack.wordpress.com
	 * because the iOS app relies on seeing a request to /log-in$ to show its
	 * native credentials form.
	 */

	// 2023-01-23: For some reason (yet unknown), the path replacement below
	// is happening twice. Until we determine and fix the root cause, this
	// guard exists to stop it from happening.
	const pathAlreadyUpdated = context.path.includes( 'log-in/jetpack' );
	if ( pathAlreadyUpdated ) {
		next();
		return;
	}

	if (
		( isJetpack !== 'jetpack' &&
			redirect_to?.includes( 'jetpack/connect' ) &&
			! isUserComingFromMigrationPlugin ) ||
		isUserComingFromPricingPage
	) {
		return context.redirect( context.path.replace( 'log-in', 'log-in/jetpack' ) );
	}
	next();
}
