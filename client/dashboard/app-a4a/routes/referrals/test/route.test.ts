/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import {
	mockAgencyProducts,
	mockCommissionPayout,
	mockReferrals,
	renderRoute,
} from '../../../../test-utils/render-route';
import '../../../../agency/earn/referrals';
import '../../../../agency/layout';

describe( '/referrals', () => {
	test( 'renders', async () => {
		mockReferrals();
		mockCommissionPayout();
		mockAgencyProducts();

		renderRoute( '/referrals', { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Referrals' } ) ).toBeVisible();
	} );
} );
