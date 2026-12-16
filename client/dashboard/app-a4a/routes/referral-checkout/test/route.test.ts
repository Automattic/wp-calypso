/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import {
	mockAgency,
	mockAgencyProducts,
	mockLicenses,
	renderRoute,
	testAgency,
} from '../../../../test-utils/render-route';
import '../../../../agency/marketplace/referral-checkout';
import '../../../../agency/layout';
import type { AgencyProductFamily } from '@automattic/api-core';

describe( '/referral-checkout', () => {
	test( 'renders', async () => {
		window.sessionStorage.setItem(
			'referrals-shopping-card-selected-items',
			'jetpack-backup-t1:1'
		);
		mockAgency( { ...testAgency, approval_status: 'approved' } );

		mockAgencyProducts( [
			{
				slug: 'jetpack-backup-t1',
				products: [ { name: 'Jetpack VaultPress Backup (10GB)', slug: 'jetpack-backup-t1' } ],
			} as AgencyProductFamily,
		] );
		mockLicenses();

		renderRoute( '/referral-checkout', { app: 'a4a' } );

		expect(
			await screen.findByRole( 'heading', { name: 'Request client payment' } )
		).toBeVisible();
	} );
} );
