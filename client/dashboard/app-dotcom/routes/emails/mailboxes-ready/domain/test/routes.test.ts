/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockPreferences, renderRoute, testSite } from '../../../../test-utils/render-route';
import '../../../../../../emails/mailboxes-ready';

describe( '/emails/mailboxes-ready/$domain', () => {
	beforeEach( () => {
		mockPreferences();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.2/domain-details/example.com/' )
			.query( true )
			.reply( 200, { domain: 'example.com', blog_id: testSite.ID } );
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/wpcom/v2/sites/${ testSite.ID }/emails/accounts/example.com/mailboxes` )
			.query( true )
			.reply( 200, {
				accounts: [
					{
						account_type: 'titan',
						warnings: [],
						emails: [ { mailbox: 'hello', domain: 'example.com', warnings: [] } ],
					},
				],
			} );
	} );

	test( 'renders', async () => {
		await renderRoute( '/emails/mailboxes-ready/example.com?mailboxes=hello' );

		expect(
			await screen.findByRole( 'heading', { name: 'Your mailbox is ready!' } )
		).toBeVisible();
	} );
} );
