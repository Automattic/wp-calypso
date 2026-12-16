/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import {
	mockAgencyProducts,
	mockCommissionPayout,
	mockReferrals,
	renderRoute,
} from '../../../../../test-utils/render-route';
import '../../../../../agency/earn/referrals/referral/overview';
import '../../../../../agency/layout';
import type { ReferralApiResponse } from '@automattic/api-core';

const testReferral = {
	client: { id: 5, email: 'client@example.com' },
	products: [],
} as unknown as ReferralApiResponse;

describe( '/referrals/$referralId', () => {
	test( 'renders', async () => {
		mockReferrals( [ testReferral ] );
		mockAgencyProducts();
		mockCommissionPayout();

		renderRoute( `/referrals/${ testReferral.client.id }`, { app: 'a4a' } );

		// The `<wbr>` that lets the email wrap puts a space in the heading's accessible name.
		expect( await screen.findByRole( 'heading', { name: 'client @example.com' } ) ).toBeVisible();
	} );
} );
