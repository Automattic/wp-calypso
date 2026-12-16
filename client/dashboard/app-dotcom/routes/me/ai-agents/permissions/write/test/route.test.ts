/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import {
	mockTeams,
	mockUserSettings,
	renderRoute,
} from '../../../../../../../test-utils/render-route';
import '..';

describe( '/me/ai-agents/permissions/write', () => {
	beforeEach( () => {
		config.enable( 'mcp-settings' );
		mockUserSettings();
		mockTeams();
	} );

	afterEach( () => {
		config.disable( 'mcp-settings' );
	} );

	test( 'renders', async () => {
		renderRoute( '/me/ai-agents/permissions/write' );

		expect( await screen.findByRole( 'heading', { name: 'Write' } ) ).toBeVisible();
	} );
} );
