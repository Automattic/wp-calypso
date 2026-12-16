/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { renderRoute } from '../../../../../test-utils/render-route';
import '..';

describe( '/emails/add-forwarder', () => {
	beforeEach( () => {
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1/me/mailboxes' )
			.query( true )
			.reply( 200, [] );
	} );

	test( 'renders', async () => {
		renderRoute( '/emails/add-forwarder' );

		expect( await screen.findByRole( 'heading', { name: 'Add email forwarder' } ) ).toBeVisible();
	} );
} );
