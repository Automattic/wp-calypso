/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockSites,
	mockTeams,
	mockUserSettings,
	renderRoute,
} from '../../../../../test-utils/render-route';
import '..';

describe( '/me/agent', () => {
	beforeEach( () => {
		config.enable( 'mcp-settings' );
		mockUserSettings();
		mockSites();
		mockTeams();
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/wordpress-agent/slack/connections' )
			.query( true )
			.reply( 200, { connections: [] } );
	} );

	afterEach( () => {
		config.disable( 'mcp-settings' );
	} );

	test( 'renders', async () => {
		renderRoute( '/me/agent' );

		expect( await screen.findByRole( 'heading', { name: 'WordPress Agent' } ) ).toBeVisible();
	} );
} );
