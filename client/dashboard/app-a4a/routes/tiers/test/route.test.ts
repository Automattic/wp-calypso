/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import { mockAmplifyReports, renderRoute } from '../../../../test-utils/render-route';
import '../../../../agency/tiers';
import '../../../../agency/layout';

describe( '/tiers', () => {
	test( 'renders', async () => {
		mockAmplifyReports();

		renderRoute( '/tiers', { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Agency tier' } ) ).toBeVisible();
	} );
} );
