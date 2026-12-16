/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import {
	mockAgencySitesWithPlugins,
	mockAnnouncements,
	mockCommissionPayout,
	mockLicenses,
	mockReferrals,
	renderRoute,
} from '../../../../test-utils/render-route';
import '../../../../agency/overview';
import '../../../../agency/layout';

describe( '/overview', () => {
	test( 'renders', async () => {
		mockAnnouncements();
		mockReferrals();
		mockCommissionPayout();
		mockLicenses();
		mockAgencySitesWithPlugins();

		renderRoute( '/overview', { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Test Agency' } ) ).toBeVisible();
	} );
} );
