/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import { mockUserSettings, renderRoute } from '../../../test-utils/render-route';
import '../../../../../me/notifications';

describe( '/me/notifications', () => {
	beforeEach( () => {
		mockUserSettings();
	} );

	test( 'renders', async () => {
		await renderRoute( '/me/notifications' );

		expect( await screen.findByRole( 'heading', { name: 'Notifications' } ) ).toBeVisible();
	} );
} );
