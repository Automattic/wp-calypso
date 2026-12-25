import config from '@automattic/calypso-config';
import page from '@automattic/calypso-router';
import {
	makeLayout,
	render as clientRender,
	redirectToMultiSiteDashboard,
} from 'calypso/controller';
import { setupPreferences } from 'calypso/controller/preferences';
import * as controller from './controller';

import './style.scss';

export default function () {
	page( '/me', redirectToMultiSiteDashboard( '/me', 'me-profile' ) );

	// Redirect previous URLs
	page( '/me/profile', controller.profileRedirect, makeLayout, clientRender );
	page( '/me/public-profile', controller.profileRedirect, makeLayout, clientRender );

	// Redirect legacy URLs
	page( '/me/trophies', controller.profileRedirect, makeLayout, clientRender );
	page( '/me/find-friends', controller.profileRedirect, makeLayout, clientRender );

	// Telegram bot connection links land here with `telegram_id`, `token`, `ts` and `bot`, which the
	// Dashboard reads.
	page( '/me/get-apps/telegram-connect', redirectToMultiSiteDashboard( '/me/agent', 'me-agent' ) );
	if ( config.isEnabled( 'wordpress-agent-slack' ) ) {
		// Slack pairing links land here with `pair_token` and `slack`, which the Dashboard reads.
		page( '/me/get-apps/wordpress-agent', redirectToMultiSiteDashboard( '/me/agent', 'me-agent' ) );
	}

	page( '/me/get-apps', controller.appsRedirect );
	page( '/me/developer', controller.developerRedirect );

	if ( config.isEnabled( 'sign-in-with-claude' ) ) {
		page(
			'/me/connect-claude',
			setupPreferences,
			controller.connectClaude,
			makeLayout,
			clientRender
		);
	}

	// Old setup URLs; manual setup now lives in the dashboard.
	page( '/me/mcp/setup', redirectToMultiSiteDashboard( '/me/preferences/mcp/setup', 'me-mcp' ) );
	page( '/me/mcp-setup', redirectToMultiSiteDashboard( '/me/preferences/mcp/setup', 'me-mcp' ) );
	page( '/me/mcp/read', redirectToMultiSiteDashboard( '/me/preferences/mcp/read', 'me-mcp' ) );
	page( '/me/mcp/write', redirectToMultiSiteDashboard( '/me/preferences/mcp/write', 'me-mcp' ) );
	page(
		'/me/mcp/mcp-sites',
		redirectToMultiSiteDashboard( '/me/preferences/mcp/mcp-sites', 'me-mcp' )
	);
	page(
		'/me/mcp/add-site',
		redirectToMultiSiteDashboard( '/me/preferences/mcp/mcp-sites', 'me-mcp' )
	);
	page( '/me/mcp', redirectToMultiSiteDashboard( '/me/mcp', 'me-mcp' ) );
}
