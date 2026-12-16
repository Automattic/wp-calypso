/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockTeams, renderRoute, testAgency } from '../../../../../test-utils/render-route';
import '../../../../../agency/resources/mcp';
import '../../../../../agency/layout';

describe( '/agency/ai', () => {
	test( 'renders', async () => {
		mockTeams();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/wpcom/v2/agency/${ testAgency.id }/a4a-mcp/settings` )
			.query( true )
			.reply( 200, {} );

		renderRoute( '/agency/ai', { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'AI and MCP' } ) ).toBeVisible();
	} );
} );
