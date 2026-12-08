/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import { mockUserSettings, renderRoute } from '../../../../test-utils/render-route';
import '../../../../../../me/privacy';

describe( '/me/preferences/privacy', () => {
	beforeEach( () => {
		mockUserSettings();
	} );

	test( 'renders', async () => {
		await renderRoute( '/me/preferences/privacy' );

		expect( await screen.findByRole( 'heading', { name: 'Privacy' } ) ).toBeVisible();
	} );
} );
