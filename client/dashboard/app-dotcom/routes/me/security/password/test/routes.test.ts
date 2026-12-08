/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import { mockUserSettings, renderRoute } from '../../../../test-utils/render-route';
import '..';

describe( '/me/security/password', () => {
	beforeEach( () => {
		mockUserSettings();
	} );

	test( 'renders', async () => {
		renderRoute( '/me/security/password' );

		expect( await screen.findByRole( 'heading', { name: 'Password' } ) ).toBeVisible();
	} );
} );
