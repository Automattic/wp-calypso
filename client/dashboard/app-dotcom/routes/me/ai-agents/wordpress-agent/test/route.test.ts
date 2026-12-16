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
} from '../../../../../../test-utils/render-route';
import '..';

describe( '/me/ai-agents/wordpress-agent', () => {
	beforeEach( () => {
		config.enable( 'mcp-settings' );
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
	} );

	test( 'renders', async () => {
		renderRoute( '/me/ai-agents/wordpress-agent' );

		expect( await screen.findByRole( 'heading', { name: 'WordPress Agent' } ) ).toBeVisible();
	} );
} );
