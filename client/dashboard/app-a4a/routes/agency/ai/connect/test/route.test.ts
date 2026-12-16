/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import { mockTeams, renderRoute } from '../../../../../../test-utils/render-route';
import '../../../../../../agency/resources/mcp/connect-agent';
import '../../../../../../agency/layout';

describe( '/agency/ai/connect', () => {
	test( 'renders', async () => {
		mockTeams();
		renderRoute( '/agency/ai/connect', { app: 'a4a' } );

		expect(
			await screen.findByRole( 'heading', { name: 'Connect external AI assistant' } )
		).toBeVisible();
	} );
} );
