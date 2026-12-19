/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import { mockUserSettings, renderRoute } from '../../../../../../test-utils/render-route';
import '..';

describe( '/me/security/qr-login', () => {
	beforeEach( () => {
		mockUserSettings();
	} );

	test( 'renders', async () => {
		renderRoute( '/me/security/qr-login?origin=woocommerce' );

		expect( await screen.findByRole( 'heading', { name: 'Sign in to mobile app' } ) ).toBeVisible();
	} );
} );
