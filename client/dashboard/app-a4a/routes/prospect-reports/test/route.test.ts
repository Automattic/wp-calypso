/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import { mockAmplifyReports, renderRoute } from '../../../../test-utils/render-route';
import '../../../../agency/amplify';
import '../../../../agency/layout';

describe( '/prospect-reports', () => {
	test( 'renders', async () => {
		mockAmplifyReports();

		renderRoute( '/prospect-reports', { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Prospect reports' } ) ).toBeVisible();
	} );
} );
