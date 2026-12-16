/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { renderRoute } from '../../../../../test-utils/render-route';
import '../../../../../agency-client/subscriptions';

describe( '/client/subscriptions', () => {
	test( 'renders', async () => {
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/agency' )
			.query( true )
			.reply( 200, { is_client_user: true } );

		renderRoute( '/client/subscriptions', { app: 'a4a' } );

		expect(
			await screen.findByRole( 'heading', { name: 'Agency Client Subscriptions' } )
		).toBeVisible();
	} );
} );
