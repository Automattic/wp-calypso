/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import { mockUserSettings, renderRoute } from '../../../../test-utils/render-route';
import '../../../../../../me/language';

describe( '/me/preferences/language', () => {
	beforeEach( () => {
		mockUserSettings();
	} );

	test( 'renders', async () => {
		await renderRoute( '/me/preferences/language' );

		expect( await screen.findByRole( 'heading', { name: 'Language' } ) ).toBeVisible();
	} );
} );
