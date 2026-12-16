/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import { mockTeams, renderRoute } from '../../../../../../test-utils/render-route';
import '..';
import '../../../../layout';

describe( '/agency/ai/prompts', () => {
	test( 'renders', async () => {
		mockTeams();
		renderRoute( '/agency/ai/prompts', { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Starter prompts' } ) ).toBeVisible();
	} );
} );
