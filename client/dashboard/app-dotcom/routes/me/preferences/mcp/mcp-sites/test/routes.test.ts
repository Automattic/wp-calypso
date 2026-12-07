/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockUserSettings, renderRoute } from '../../../../../test-utils/render-route';
import '../../../../../../../me/mcp/mcp-sites';

describe( '/me/preferences/mcp/mcp-sites', () => {
	beforeEach( () => {
		config.enable( 'mcp-settings' );
		mockUserSettings();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/read/teams' )
			.query( true )
			.reply( 200, { number: 0, teams: [] } );
	} );

	afterEach( () => {
		config.disable( 'mcp-settings' );
	} );

	test( 'renders', async () => {
		await renderRoute( '/me/preferences/mcp/mcp-sites' );

		expect(
			await screen.findByRole( 'heading', { name: 'Manage MCP access by site' } )
		).toBeVisible();
	} );
} );
