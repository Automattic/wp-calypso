/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockUserSettings, renderRoute } from '../../../../../test-utils/render-route';
import '..';

describe( '/me/agents', () => {
	beforeEach( () => {
		config.enable( 'mcp-settings' );
		mockUserSettings();
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/me/mcp-connections' )
			.query( true )
			.reply( 200, { connections: [], access_level: null, other_connections: 0 } );
	} );

	afterEach( () => {
		config.disable( 'mcp-settings' );
	} );

	test( 'renders', async () => {
		renderRoute( '/me/agents' );

		expect( await screen.findByRole( 'heading', { name: 'Agents' } ) ).toBeVisible();
	} );
} );
