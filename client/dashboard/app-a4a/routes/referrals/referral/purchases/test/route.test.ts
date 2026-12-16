/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import {
	mockAgencyProducts,
	mockCommissionPayout,
	mockReferrals,
	renderRoute,
} from '../../../../../../test-utils/render-route';
import '../../../../../../agency/earn/referrals/referral/purchases';
import '../../../../../../agency/layout';
import type { ReferralApiResponse } from '@automattic/api-core';

const testReferral = {
	client: { id: 5, email: 'client@example.com' },
	products: [],
} as unknown as ReferralApiResponse;

describe( '/referrals/$referralId/purchases', () => {
	test( 'renders', async () => {
		mockReferrals( [ testReferral ] );
		mockAgencyProducts();
		mockCommissionPayout();

		renderRoute( `/referrals/${ testReferral.client.id }/purchases`, { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Purchases' } ) ).toBeVisible();
	} );
} );
