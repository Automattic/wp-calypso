/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import { mockUserSettings, renderRoute } from '../../../../test-utils/render-route';
import '../../../../../../me/security-password';

describe( '/me/security/password', () => {
	beforeEach( () => {
		mockUserSettings();
	} );

	test( 'renders', async () => {
		await renderRoute( '/me/security/password' );

		expect( await screen.findByRole( 'heading', { name: 'Password' } ) ).toBeVisible();
	} );
} );
