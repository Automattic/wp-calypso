/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { vi } from 'vitest';
import { renderRoute } from '../../../../test-utils/render-route';
import '..';
import type { ReactNode } from 'react';

// The inbox starts a notifications client that polls the API and opens a websocket.
vi.mock( '@automattic/notifications/src/inbox', () => ( {
	default: ( { renderLayout }: { renderLayout: ( panes: object ) => ReactNode } ) =>
		renderLayout( { list: null, detail: null } ),
} ) );

describe( '/notifications', () => {
	describe( 'in a dashboard with notifications', () => {
		beforeEach( () => {
			// The notifications bell keeps this request open to hear about new notes.
			nock( 'https://public-api.wordpress.com' )
				.get( '/rest/v1.1/pinghub/wpcom/me/newest-note-data' )
				.query( true )
				.reply( 200, () => new Promise( () => {} ) );
		} );

		test( 'renders', async () => {
			renderRoute( '/notifications', { supports: { notifications: true } } );

			expect(
				await screen.findByRole( 'heading', { name: 'No notification selected' } )
			).toBeVisible();
		} );

		test( 'shows the not found page for a note’s address', async () => {
			renderRoute( '/notifications/123', { supports: { notifications: true } } );

			expect( await screen.findByRole( 'heading', { name: '404 Not Found' } ) ).toBeVisible();
		} );
	} );

	test( 'shows the not found page in a dashboard without notifications', async () => {
		renderRoute( '/notifications', { supports: { notifications: false } } );

		expect( await screen.findByRole( 'heading', { name: '404 Not Found' } ) ).toBeVisible();
	} );
} );
