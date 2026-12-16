/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import {
	mockAgencyProducts,
	mockAnnouncements,
	mockLicenses,
	mockReferrals,
	renderRoute,
} from '../../../../test-utils/render-route';
import '../../../../agency/marketplace/products';
import '../../../../agency/layout';

describe( '/products', () => {
	test( 'renders', async () => {
		mockAgencyProducts();
		mockLicenses();
		mockReferrals();
		mockAnnouncements();

		renderRoute( '/products', { app: 'a4a' } );

		expect(
			await screen.findByRole( 'heading', { name: 'Extend your clients’ sites' } )
		).toBeVisible();
	} );
} );
