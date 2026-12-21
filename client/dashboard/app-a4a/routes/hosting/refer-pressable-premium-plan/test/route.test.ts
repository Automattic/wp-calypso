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

describe( '/hosting/refer-pressable-premium-plan', () => {
	test( 'renders', async () => {
		mockAgencyProducts();
		mockLicenses();
		mockReferrals();
		mockAnnouncements();
		mockWooCountryRegions();

		renderRoute( '/hosting/refer-pressable-premium-plan', { app: 'a4a' } );

		expect(
			await screen.findByRole( 'heading', { name: 'Refer your client to a Premium plan' } )
		).toBeVisible();
	} );
} );
