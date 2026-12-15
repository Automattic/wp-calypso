import config from '@automattic/calypso-config';
import page from '@automattic/calypso-router';
import {
	makeLayout,
	render as clientRender,
	setSelectedSiteIdByOrigin,
	maybeRedirectToMultiSiteDashboard,
} from 'calypso/controller';
import { setupPreferences } from 'calypso/controller/preferences';
import { TELEGRAM_CONNECT_PATH, telegramConnect } from 'calypso/telegram-connect/controller';
import { WORDPRESS_AGENT_PATH, wordpressAgent } from 'calypso/wordpress-agent/controller';
import * as controller from './controller';

import './style.scss';

export default function () {
	page(
		'/me',
		controller.maybeRedirectToDashboard,
		setupPreferences,
		maybeRedirectToMultiSiteDashboard( '/me' ),
		controller.sidebar,
		setSelectedSiteIdByOrigin,
		controller.profile,
		makeLayout,
		clientRender
	);

	// Redirect previous URLs
	page( '/me/profile', controller.profileRedirect, makeLayout, clientRender );
	page( '/me/public-profile', controller.profileRedirect, makeLayout, clientRender );

	// Redirect legacy URLs
	page( '/me/trophies', controller.profileRedirect, makeLayout, clientRender );
	page( '/me/find-friends', controller.profileRedirect, makeLayout, clientRender );

	page( TELEGRAM_CONNECT_PATH, setupPreferences, telegramConnect, makeLayout, clientRender );
	if ( config.isEnabled( 'wordpress-agent-slack' ) ) {
		page(
			WORDPRESS_AGENT_PATH,
			setupPreferences,
			controller.sidebar,
			wordpressAgent,
			makeLayout,
			clientRender
		);
	}

	page( '/me/get-apps', controller.appsRedirect );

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
	page(
		'/me/mcp/setup',
		maybeRedirectToMultiSiteDashboard( '/me/preferences/mcp/setup', () => true )
	);
	page(
		'/me/mcp-setup',
		maybeRedirectToMultiSiteDashboard( '/me/preferences/mcp/setup', () => true )
	);
	page(
		'/me/mcp/read',
		setupPreferences,
		maybeRedirectToMultiSiteDashboard( '/me/preferences/mcp/read' ),
		controller.sidebar,
		controller.mcpRead,
		makeLayout,
		clientRender
	);
	page(
		'/me/mcp/write',
		setupPreferences,
		maybeRedirectToMultiSiteDashboard( '/me/preferences/mcp/write' ),
		controller.sidebar,
		controller.mcpWrite,
		makeLayout,
		clientRender
	);
	page(
		'/me/mcp/mcp-sites',
		setupPreferences,
		maybeRedirectToMultiSiteDashboard( '/me/preferences/mcp/mcp-sites' ),
		controller.sidebar,
		controller.mcpMcpSites,
		makeLayout,
		clientRender
	);
	page(
		'/me/mcp/add-site',
		setupPreferences,
		maybeRedirectToMultiSiteDashboard( '/me/preferences/mcp/mcp-sites' ),
		controller.sidebar,
		controller.mcpAddSite,
		makeLayout,
		clientRender
	);
	page(
		'/me/mcp',
		setupPreferences,
		maybeRedirectToMultiSiteDashboard( '/me/mcp' ),
		controller.sidebar,
		controller.mcp,
		makeLayout,
		clientRender
	);
}
