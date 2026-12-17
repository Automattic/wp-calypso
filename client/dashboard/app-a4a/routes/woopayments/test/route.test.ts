/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import {
	mockAgencySitesWithPlugins,
	mockLicenses,
	renderRoute,
} from '../../../../test-utils/render-route';
import '..';
import '../../layout';

describe( '/woopayments', () => {
	test( 'renders', async () => {
		mockAgencySitesWithPlugins();
		mockLicenses();

		renderRoute( '/woopayments', { app: 'a4a' } );

		expect(
			await screen.findByRole( 'heading', { name: 'WooPayments commissions' } )
		).toBeVisible();
	} );
} );
