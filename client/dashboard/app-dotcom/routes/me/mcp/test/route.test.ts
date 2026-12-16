/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockSites, mockUserSettings, renderRoute } from '../../../../../test-utils/render-route';
import '../../agents/connect/setup';
import '../../agents/access';
import '../../agents/access/sites';
import '../../agents/access/read';
import '../../agents/access/write';

describe( '/me/mcp', () => {
	beforeEach( () => {
		config.enable( 'mcp-settings' );
		mockUserSettings();
		mockSites();
		mockTeams();
	} );

	afterEach( () => {
		config.disable( 'mcp-settings' );
	} );

	test.each( [
		[ '/me/mcp', '/me/agents/access', 'Access settings' ],
		[ '/me/mcp/read', '/me/agents/access/read', 'Read' ],
		[ '/me/mcp/write', '/me/agents/access/write', 'Write' ],
		[ '/me/mcp/mcp-sites', '/me/agents/access/sites', 'Manage access by site' ],
		[ '/me/mcp/add-site', '/me/agents/access/sites', 'Manage access by site' ],
		[ '/me/mcp/setup', '/me/agents/connect/setup', 'Connect AI agent' ],
		[ '/me/mcp/unknown', '/me/agents/access', 'Access settings' ],
	] )( 'redirects %s to %s', async ( from, to, heading ) => {
		const { router } = renderRoute( from );

		expect( await screen.findByRole( 'heading', { name: heading } ) ).toBeVisible();
		expect( router.state.location.pathname ).toBe( to );
	} );
} );
