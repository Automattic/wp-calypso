/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import { mockUserSettings, renderRoute } from '../../../../test-utils/render-route';
import '../../../../../../me/blocked-sites';

describe( '/me/preferences/blocked-sites', () => {
	beforeEach( () => {
		mockUserSettings();
	} );

	test( 'renders', async () => {
		await renderRoute( '/me/preferences/blocked-sites' );

		expect( await screen.findByRole( 'heading', { name: 'Blocked sites' } ) ).toBeVisible();
	} );
} );
