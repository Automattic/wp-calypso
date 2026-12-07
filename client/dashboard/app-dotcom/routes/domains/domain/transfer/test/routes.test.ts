/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import { mockPreferences, mockDomain, renderRoute } from '../../../../test-utils/render-route';
import '../../../../../../domains/domain-transfer';

describe( '/domains/$domainName/transfer', () => {
	beforeEach( () => {
		mockPreferences();
		mockDomain();
	} );

	test( 'renders', async () => {
		await renderRoute( '/domains/example.com/transfer' );

		expect( await screen.findByRole( 'heading', { name: 'Transfer' } ) ).toBeVisible();
	} );
} );
