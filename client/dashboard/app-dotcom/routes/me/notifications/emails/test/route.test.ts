/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import {
	mockTeams,
	mockUserSettings,
	renderRoute,
} from '../../../../../../test-utils/render-route';
import '..';

describe( '/me/notifications/emails', () => {
	beforeEach( () => {
		mockUserSettings();
		mockTeams();
	} );

	test( 'renders', async () => {
		renderRoute( '/me/notifications/emails' );

		expect( await screen.findByRole( 'heading', { name: 'Emails' } ) ).toBeVisible();
	} );
} );
