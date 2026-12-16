/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockSites, mockUserSettings, renderRoute } from '../../../../../test-utils/render-route';
import '../../ai-agents/connect/setup';
import '../../ai-agents/permissions';
import '../../ai-agents/permissions/sites';
import '../../ai-agents/permissions/read';
import '../../ai-agents/permissions/write';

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
		[ '/me/mcp', '/me/ai-agents/permissions', 'Permissions' ],
		[ '/me/mcp/read', '/me/ai-agents/permissions/read', 'Read' ],
		[ '/me/mcp/write', '/me/ai-agents/permissions/write', 'Write' ],
		[ '/me/mcp/mcp-sites', '/me/ai-agents/permissions/sites', 'Manage access by site' ],
		[ '/me/mcp/add-site', '/me/ai-agents/permissions/sites', 'Manage access by site' ],
		[ '/me/mcp/setup', '/me/ai-agents/connect/setup', 'Connect AI agent' ],
		[ '/me/mcp/unknown', '/me/ai-agents/permissions', 'Permissions' ],
	] )( 'redirects %s to %s', async ( from, to, heading ) => {
		const { router } = renderRoute( from );

		expect( await screen.findByRole( 'heading', { name: heading } ) ).toBeVisible();
		expect( router.state.location.pathname ).toBe( to );
	} );
} );
