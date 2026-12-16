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
import '../../../agents/connect/setup';
import '../../../agents/permissions';
import '../../../agents/permissions/sites';
import '../../../agents/permissions/read';
import '../../../agents/permissions/write';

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
		[ '/me/preferences/mcp', '/me/agents/permissions', 'Agent permissions' ],
		[ '/me/preferences/mcp/write', '/me/agents/permissions/write', 'Write' ],
		[ '/me/preferences/mcp/setup', '/me/agents/connect/setup', 'Connect AI agent' ],
	] )( 'redirects %s to %s', async ( from, to, heading ) => {
		const { router } = renderRoute( from );

		expect( await screen.findByRole( 'heading', { name: heading } ) ).toBeVisible();
		expect( router.state.location.pathname ).toBe( to );
	} );
} );
