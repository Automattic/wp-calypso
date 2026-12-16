/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockSites, mockUserSettings, renderRoute } from '../../../../../test-utils/render-route';
import '../../agents/connect/setup';
import '../../agents/permissions';
import '../../agents/permissions/sites';
import '../../agents/permissions/read';
import '../../agents/permissions/write';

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
		[ '/me/mcp', '/me/agents/permissions', 'Agent permissions' ],
		[ '/me/mcp/read', '/me/agents/permissions/read', 'Read' ],
		[ '/me/mcp/write', '/me/agents/permissions/write', 'Write' ],
		[ '/me/mcp/mcp-sites', '/me/agents/permissions/sites', 'Manage access by site' ],
		[ '/me/mcp/add-site', '/me/agents/permissions/sites', 'Manage access by site' ],
		[ '/me/mcp/setup', '/me/agents/connect/setup', 'Connect AI agent' ],
		[ '/me/mcp/unknown', '/me/agents/permissions', 'Agent permissions' ],
	] )( 'redirects %s to %s', async ( from, to, heading ) => {
		const { router } = renderRoute( from );

		expect( await screen.findByRole( 'heading', { name: heading } ) ).toBeVisible();
		expect( router.state.location.pathname ).toBe( to );
	} );
} );
