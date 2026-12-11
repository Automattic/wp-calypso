/**
 * @vitest-environment jsdom
 */

import { randomUUID } from 'node:crypto';
import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockPreferences,
	mockSite,
	renderRoute,
	testSite,
} from '../../../../../../../../test-utils/render-route';
import '..';

describe( '/emails/add-mailbox/$domain/$provider/$interval', () => {
	beforeEach( () => {
		// jsdom has no `crypto.randomUUID`, which the mailbox form uses.
		Object.defineProperty( window.crypto, 'randomUUID', {
			configurable: true,
			value: randomUUID,
		} );
		mockPreferences();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.2/domain-details/example.com/' )
			.query( true )
			.reply( 200, { domain: 'example.com', blog_id: testSite.ID } );
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/sites/${ testSite.ID }` )
			.query( true )
			.reply( 200, testSite );
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/rest/v1.1/sites/${ testSite.ID }/products` )
			.query( true )
			.reply( 200, {} );
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/emails/accounts/example.com/mailboxes` )
			.query( true )
			.reply( 200, { accounts: [] } );
		mockSite();
	} );

	test( 'renders', async () => {
		renderRoute( '/emails/add-mailbox/example.com/titan/annually' );

		expect(
			await screen.findByRole( 'heading', { name: 'Add Professional Email' } )
		).toBeVisible();
	} );
} );
