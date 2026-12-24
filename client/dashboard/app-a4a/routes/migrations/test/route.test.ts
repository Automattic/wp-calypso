/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import {
	mockAgencySitesWithPlugins,
	mockSites,
	renderRoute,
} from '../../../../test-utils/render-route';
import '..';
import '../../layout';

describe( '/migrations', () => {
	test( 'renders', async () => {
		mockSites();

		mockAgencySitesWithPlugins();

		renderRoute( '/migrations', { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Migrations' } ) ).toBeVisible();
	} );
} );
