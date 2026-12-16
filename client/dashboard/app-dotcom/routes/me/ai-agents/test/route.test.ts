/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import { mockUserSettings, renderRoute } from '../../../../../test-utils/render-route';
import '..';

describe( '/me/ai-agents', () => {
	beforeEach( () => {
		config.enable( 'mcp-settings' );
		mockUserSettings();
	} );

	afterEach( () => {
		config.disable( 'mcp-settings' );
	} );

	test( 'renders', async () => {
		renderRoute( '/me/ai-agents' );

		expect( await screen.findByRole( 'heading', { name: 'AI agents' } ) ).toBeVisible();
	} );
} );
