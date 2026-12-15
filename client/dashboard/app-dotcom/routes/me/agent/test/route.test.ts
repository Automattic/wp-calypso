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
	testSite,
} from '../../../../../test-utils/render-route';
import '../../agents/wordpress-agent';

describe( '/me/agent', () => {
	beforeEach( () => {
		config.enable( 'mcp-settings' );
		config.enable( 'wordpress-agent-slack' );
		mockUserSettings();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/read/teams' )
			.query( true )
			.reply( 200, { number: 0, teams: [] } );
		mockSites();
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/wordpress-agent/slack/connections' )
			.query( true )
			.reply( 200, { connections: [] } );
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/sites/${ testSite.ID }/big-sky-plugin` )
			.query( true )
			.reply( 200, {} );
	} );

	afterEach( () => {
		config.disable( 'mcp-settings' );
		config.disable( 'wordpress-agent-slack' );
	} );

	test( 'redirects to the WordPress Agent screen and keeps the connection params', async () => {
		const { router } = renderRoute( '/me/agent?slack=connected' );

		expect( await screen.findByRole( 'heading', { name: 'WordPress Agent' } ) ).toBeVisible();
		expect( router.state.location.pathname ).toBe( '/me/agents/wordpress-agent' );
		expect(
			await screen.findAllByText( 'WordPress Agent was installed successfully.' )
		).not.toHaveLength( 0 );
	} );
} );
