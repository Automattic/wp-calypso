/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockSites, mockUserSettings, renderRoute } from '../../../../../test-utils/render-route';
import '../../agents/connect/setup';
import '../../agents/mcp';
import '../../agents/mcp/mcp-sites';
import '../../agents/mcp/read';
import '../../agents/mcp/write';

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
		[ '/me/mcp', '/me/agents/mcp', 'MCP settings' ],
		[ '/me/mcp/read', '/me/agents/mcp/read', 'Read' ],
		[ '/me/mcp/write', '/me/agents/mcp/write', 'Write' ],
		[ '/me/mcp/mcp-sites', '/me/agents/mcp/mcp-sites', 'Manage MCP access by site' ],
		[ '/me/mcp/add-site', '/me/agents/mcp/mcp-sites', 'Manage MCP access by site' ],
		[ '/me/mcp/setup', '/me/agents/connect/setup', 'Connect AI agent' ],
		[ '/me/mcp/unknown', '/me/agents/mcp', 'MCP settings' ],
	] )( 'redirects %s to %s', async ( from, to, heading ) => {
		const { router } = renderRoute( from );

		expect( await screen.findByRole( 'heading', { name: heading } ) ).toBeVisible();
		expect( router.state.location.pathname ).toBe( to );
	} );
} );
