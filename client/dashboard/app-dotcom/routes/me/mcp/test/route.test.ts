/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockSites, mockUserSettings, renderRoute } from '../../../../../test-utils/render-route';
import '../../preferences/mcp';
import '../../preferences/mcp/mcp-sites';
import '../../preferences/mcp/read';
import '../../preferences/mcp/setup';
import '../../preferences/mcp/write';

describe( '/me/mcp', () => {
	beforeEach( () => {
		config.enable( 'mcp-settings' );
		mockUserSettings();
		mockSites();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/read/teams' )
			.query( true )
			.reply( 200, { number: 0, teams: [] } );
	} );

	afterEach( () => {
		config.disable( 'mcp-settings' );
	} );

	test.each( [
		[ '/me/mcp', '/me/preferences/mcp', 'AI and MCP' ],
		[ '/me/mcp/read', '/me/preferences/mcp/read', 'Read' ],
		[ '/me/mcp/write', '/me/preferences/mcp/write', 'Write' ],
		[ '/me/mcp/mcp-sites', '/me/preferences/mcp/mcp-sites', 'Manage MCP access by site' ],
		[ '/me/mcp/add-site', '/me/preferences/mcp/mcp-sites', 'Manage MCP access by site' ],
		[ '/me/mcp/setup', '/me/preferences/mcp/setup', 'Connect AI agent' ],
		[ '/me/mcp/unknown', '/me/preferences/mcp', 'AI and MCP' ],
	] )( 'redirects %s to %s', async ( from, to, heading ) => {
		const { router } = renderRoute( from );

		expect( await screen.findByRole( 'heading', { name: heading } ) ).toBeVisible();
		expect( router.state.location.pathname ).toBe( to );
	} );
} );
