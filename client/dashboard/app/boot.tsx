import { getPersistQueryClientPromise, queryClient } from '@automattic/api-queries';
import { captureException, initSentry } from '@automattic/calypso-sentry';
import {
	isSupportSession,
	maybeInitializeSupportSession,
} from '@automattic/calypso-support-session';
import { createRoot } from 'react-dom/client';
import '@wordpress/components/build-style/style.css';
import '@wordpress/commands/build-style/style.css';
import { loadBilmurSpa } from 'calypso/lib/bilmur-spa/module';
import loadDevHelpers from 'calypso/lib/load-dev-helpers';
import wpcom from 'calypso/lib/wp';
import { captureChatGPTSettingsCallback } from '../account/social-logins/callback';
import { captureMigrationAuthorization } from '../sites/migration/utils';
import { AUTH_QUERY_KEY, getOAuthToken, loadInitialUser, requestOAuthToken } from './auth';
import { handleOAuthCallback } from './auth/oauth-callback';
import { loadPreferencesHelper } from './dev-tools/preferences';
import { captureImmediateLogin } from './immediate-login/capture-immediate-login';
import Layout from './layout';
import { handleUncaughtError } from './logger';
import limitTotalSnackbars from './snackbars/limit-total-snackbars';
import type { AppConfig } from './context';

import './style.scss';

// Masterbar CSS loaded statically so it's available for SSR (the component is server-rendered).
// eslint-disable-next-line no-restricted-imports
import 'calypso/layout/masterbar/style.scss';
import './omnibar/style.scss';
import '@automattic/omnibar/style.scss';

function boot( config: AppConfig ) {
	captureChatGPTSettingsCallback();
	captureMigrationAuthorization();
	if ( handleOAuthCallback() ) {
		return;
	}

	const token = getOAuthToken();
	if ( ! token && requestOAuthToken() ) {
		return;
	}

	// After the OAuth redirects above, which send the URL on as it is.
	captureImmediateLogin();
	loadBilmurSpa();
	maybeInitializeSupportSession( wpcom );
	// Outside a session the client already read the token when it was created.
	if ( token && isSupportSession() ) {
		wpcom.loadToken( token );
	}
	loadDevHelpers();
	loadPreferencesHelper();
	limitTotalSnackbars();
	initSentry();

	const rootElement = document.getElementById( 'wpcom' );
	if ( rootElement === null ) {
		throw new Error( 'No root element found' );
	}
	const root = createRoot( rootElement, {
		onUncaughtError: handleUncaughtError,
	} );

	import( './omnibar' ).then( ( m ) => m.default( config ) ).catch( captureException );

	loadInitialUser()
		.then( ( user ) => {
			// Seed the query cache with the auth query result. Avoids
			// redundant request by AuthProvider.
			queryClient.setQueryDefaults( AUTH_QUERY_KEY, { meta: { persist: false } } );
			queryClient.setQueryData( AUTH_QUERY_KEY, user );
			return user.ID;
		} )
		.catch( () => undefined )
		.then( ( userId ) => getPersistQueryClientPromise( userId ) )
		.then( () => {
			root.render( <Layout config={ config } /> );
		} );
}

export default boot;
