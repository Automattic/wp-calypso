/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockSites,
	mockUserSettings,
	renderRoute,
} from '../../../../../../test-utils/render-route';
import '../../../ai-agents/connect/setup';
import '../../../ai-agents/permissions';
import '../../../ai-agents/permissions/sites';
import '../../../ai-agents/permissions/read';
import '../../../ai-agents/permissions/write';

describe( '/me/preferences/mcp', () => {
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
		[ '/me/preferences/mcp', '/me/ai-agents/permissions', 'Permissions' ],
		[ '/me/preferences/mcp/write', '/me/ai-agents/permissions/write', 'Write' ],
		[ '/me/preferences/mcp/setup', '/me/ai-agents/connect/setup', 'Connect AI agent' ],
	] )( 'redirects %s to %s', async ( from, to, heading ) => {
		const { router } = renderRoute( from );

		expect( await screen.findByRole( 'heading', { name: heading } ) ).toBeVisible();
		expect( router.state.location.pathname ).toBe( to );
	} );
} );
