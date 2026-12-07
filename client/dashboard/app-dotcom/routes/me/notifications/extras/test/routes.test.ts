/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockPreferences,
	mockUserSettings,
	renderRoute,
} from '../../../../test-utils/render-route';
import '../../../../../../me/notifications-extras';

describe( '/me/notifications/extras', () => {
	beforeEach( () => {
		mockPreferences();
		mockUserSettings();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/me/notifications/settings' )
			.query( true )
			.reply( 200, {
				blogs: [],
				other: { timeline: {}, email: {}, devices: [] },
				wpcom: {},
			} );
	} );

	test( 'renders', async () => {
		await renderRoute( '/me/notifications/extras' );

		expect( await screen.findByRole( 'heading', { name: 'Extras' } ) ).toBeVisible();
	} );
} );
