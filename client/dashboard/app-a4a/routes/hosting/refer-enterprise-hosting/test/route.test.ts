/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import {
	mockAgencyProducts,
	mockAnnouncements,
	mockLicenses,
	mockReferrals,
	mockWooCountryRegions,
	renderRoute,
} from '../../../../../test-utils/render-route';
import '../../../../../agency/refer-hosting/components/refer-hosting-form';
import '../../../layout';

describe( '/hosting/refer-enterprise-hosting', () => {
	test( 'renders', async () => {
		mockAgencyProducts();
		mockLicenses();
		mockReferrals();
		mockAnnouncements();
		mockWooCountryRegions();

		renderRoute( '/hosting/refer-enterprise-hosting', { app: 'a4a' } );

		expect(
			await screen.findByRole( 'heading', { name: 'Refer a client for WordPress VIP hosting' } )
		).toBeVisible();
	} );
} );
