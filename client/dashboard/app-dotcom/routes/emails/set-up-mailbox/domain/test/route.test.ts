/**
 * @vitest-environment jsdom
 */

import { randomUUID } from 'node:crypto';
import { mailboxAccountsQuery } from '@automattic/api-queries';
import { screen, waitFor } from '@testing-library/react';
import nock from 'nock';
import {
	mockDomain,
	mockMailboxAccounts,
	mockSite,
	queryClient,
	renderRoute,
	testDomain,
	testSite,
} from '../../../../../../test-utils/render-route';
import '../../../add-mailbox/domain/provider/interval';
import '../../..';
import type { EmailAccount } from '@automattic/api-core';

const fullAccount = {
	account_type: 'titan',
	maximum_mailboxes: 1,
	emails: [ { mailbox: 'hello' } ],
	warnings: [],
} as unknown as EmailAccount;

const accountWithFreeMailbox = {
	account_type: 'titan',
	maximum_mailboxes: 2,
	emails: [ { mailbox: 'hello' } ],
	warnings: [ { warning_slug: 'unused_mailboxes', message: '' } ],
} as unknown as EmailAccount;

describe( '/emails/set-up-mailbox/$domain', () => {
	beforeEach( () => {
		// jsdom has no `crypto.randomUUID`, which the mailbox form uses.
		Object.defineProperty( window.crypto, 'randomUUID', {
			configurable: true,
			value: randomUUID,
		} );
		mockDomain();
		mockSite();
	} );

	describe( 'with a free mailbox', () => {
		beforeEach( () => {
			mockMailboxAccounts( [ accountWithFreeMailbox ] );
			nock( 'https://public-api.wordpress.com' )
				.get( `/rest/v1.1/sites/${ testSite.ID }/products` )
				.query( true )
				.reply( 200, {} );
		} );

		test( 'renders', async () => {
			renderRoute( `/emails/set-up-mailbox/${ testDomain.domain }` );

			expect( await screen.findByRole( 'heading', { name: 'Set Up Mailbox' } ) ).toBeVisible();
		} );

		test( 'renders when the cached accounts have no free mailbox left', async () => {
			queryClient.setQueryData( mailboxAccountsQuery( testSite.ID, testDomain.domain ).queryKey, [
				fullAccount,
			] );

			renderRoute( `/emails/set-up-mailbox/${ testDomain.domain }` );

			expect( await screen.findByRole( 'heading', { name: 'Set Up Mailbox' } ) ).toBeVisible();
		} );
	} );

	test( 'redirects to /emails when no mailbox is free', async () => {
		mockMailboxAccounts( [ fullAccount ] );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1/me/mailboxes' )
			.query( true )
			.reply( 200, [] );

		const { router } = renderRoute( `/emails/set-up-mailbox/${ testDomain.domain }` );

		await waitFor( () => expect( router.state.location.pathname ).toBe( '/emails' ) );
		expect( router.state.location.search ).toMatchObject( { domainName: testDomain.domain } );
	} );
} );
