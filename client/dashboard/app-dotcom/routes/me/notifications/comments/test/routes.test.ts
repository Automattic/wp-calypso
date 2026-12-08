/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockUserSettings, renderRoute } from '../../../../test-utils/render-route';
import '../../../../../../me/notifications-comments';

describe( '/me/notifications/comments', () => {
	beforeEach( () => {
		mockUserSettings();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/me/notifications/settings' )
			.query( true )
			.reply( 200, {
				blogs: [],
				other: { timeline: {}, email: {}, devices: [] },
				wpcom: {},
			} );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/notifications/devices' )
			.query( true )
			.reply( 200, [] );
	} );

	test( 'renders', async () => {
		await renderRoute( '/me/notifications/comments' );

		expect( await screen.findByRole( 'heading', { name: 'Comments' } ) ).toBeVisible();
	} );
} );
