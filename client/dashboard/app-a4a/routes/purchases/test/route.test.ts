/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import { mockLicenses, mockPendingSites, renderRoute } from '../../../../test-utils/render-route';
import '..';
import '../../layout';

describe( '/purchases', () => {
	test( 'renders', async () => {
		mockLicenses();
		mockPendingSites();

		renderRoute( '/purchases', { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Purchases' } ) ).toBeVisible();
	} );
} );
