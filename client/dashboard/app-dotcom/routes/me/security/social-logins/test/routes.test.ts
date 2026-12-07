/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import { mockUserSettings, renderRoute } from '../../../../test-utils/render-route';
import '../../../../../../me/security-social-logins';

describe( '/me/security/social-logins', () => {
	beforeEach( () => {
		mockUserSettings();
	} );

	test( 'renders', async () => {
		await renderRoute( '/me/security/social-logins' );

		expect( await screen.findByRole( 'heading', { name: 'Social logins' } ) ).toBeVisible();
	} );
} );
