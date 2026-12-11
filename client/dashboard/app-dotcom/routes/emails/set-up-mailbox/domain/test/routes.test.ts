/**
 * @vitest-environment jsdom
 */

import { randomUUID } from 'node:crypto';
import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockPreferences, renderRoute, testSite } from '../../../../../../test-utils/render-route';
import '../../../add-mailbox/domain/provider/interval';

describe( '/emails/set-up-mailbox/$domain', () => {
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
			.get( `/wpcom/v2/sites/${ testSite.ID }/emails/accounts/example.com/mailboxes` )
			.query( true )
			.reply( 200, {
				accounts: [
					{
						account_type: 'titan',
						maximum_mailboxes: 2,
						warnings: [ { warning_slug: 'unused_mailboxes', message: '' } ],
						emails: [],
					},
				],
			} );
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/sites/${ testSite.ID }/products` )
			.query( true )
			.reply( 200, {} );
	} );

	test( 'renders', async () => {
		renderRoute( '/emails/set-up-mailbox/example.com' );

		expect( await screen.findByRole( 'heading', { name: 'Set Up Mailbox' } ) ).toBeVisible();
	} );
} );
