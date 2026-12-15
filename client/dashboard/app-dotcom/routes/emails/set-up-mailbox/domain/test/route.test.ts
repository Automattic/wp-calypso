/**
 * @vitest-environment jsdom
 */

import { randomUUID } from 'node:crypto';
import { domainQuery, mailboxAccountsQuery } from '@automattic/api-queries';
import { screen } from '@testing-library/react';
import nock from 'nock';
import { queryClient } from '../../../../../../test-utils';
import { mockPreferences, renderRoute, testSite } from '../../../../../../test-utils/render-route';
import { emailsSetUpMailboxRoute } from '../route';
import '../../../add-mailbox/domain/provider/interval';
import type { EmailAccount } from '@automattic/api-core';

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

const DOMAIN = 'example.com';
const SITE_ID = 123;

const fullAccount = {
	maximum_mailboxes: 1,
	emails: [ { mailbox: 'hello' } ],
	warnings: [],
} as unknown as EmailAccount;

const accountWithFreeMailbox = {
	maximum_mailboxes: 2,
	emails: [ { mailbox: 'hello' } ],
	warnings: [ { warning_slug: 'unused_mailboxes', message: '' } ],
} as unknown as EmailAccount;

function mockAccounts( accounts: EmailAccount[] ) {
	return nock( 'https://public-api.wordpress.com' )
		.get( `/wpcom/v2/sites/${ SITE_ID }/emails/accounts/${ DOMAIN }/mailboxes` )
		.reply( 200, { accounts } );
}

function enterSetUpMailbox( cause = 'enter' ) {
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	const beforeLoad = emailsSetUpMailboxRoute.options.beforeLoad as any;
	return beforeLoad( { cause, params: { domain: DOMAIN } } ).catch( ( error: unknown ) => error );
}

describe( 'emailsSetUpMailboxRoute', () => {
	beforeEach( () => {
		queryClient.setQueryData( domainQuery( DOMAIN ).queryKey, {
			domain: DOMAIN,
			blog_id: SITE_ID,
		} as never );
	} );

	test( 'opens when a free mailbox is missing from the cached accounts', async () => {
		queryClient.setQueryData( mailboxAccountsQuery( SITE_ID, DOMAIN ).queryKey, [ fullAccount ] );
		mockAccounts( [ accountWithFreeMailbox ] );

		expect( await enterSetUpMailbox() ).toBeUndefined();
	} );

	test( 'redirects to the emails list when no mailbox is free', async () => {
		mockAccounts( [ fullAccount ] );

		expect( await enterSetUpMailbox() ).toMatchObject( {
			options: { search: { domainName: DOMAIN } },
		} );
	} );

	test( 'does not fetch the accounts when the link is only hovered', async () => {
		const accounts = mockAccounts( [ fullAccount ] );

		expect( await enterSetUpMailbox( 'preload' ) ).toBeUndefined();
		expect( accounts.isDone() ).toBe( false );
	} );
} );
