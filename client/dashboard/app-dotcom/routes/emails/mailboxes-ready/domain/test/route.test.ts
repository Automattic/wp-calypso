/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import {
	mockDomain,
	mockMailboxAccounts,
	renderRoute,
	testDomain,
} from '../../../../../../test-utils/render-route';
import '..';
import type { EmailAccount } from '@automattic/api-core';

describe( '/emails/mailboxes-ready/$domain', () => {
	beforeEach( () => {
		mockDomain();
		mockMailboxAccounts( [
			{
				account_type: 'titan',
				warnings: [],
				emails: [ { mailbox: 'hello', domain: testDomain.domain, warnings: [] } ],
			} as unknown as EmailAccount,
		] );
	} );

	test( 'renders', async () => {
		renderRoute( `/emails/mailboxes-ready/${ testDomain.domain }?mailboxes=hello` );

		expect(
			await screen.findByRole( 'heading', { name: 'Your mailbox is ready!' } )
		).toBeVisible();
	} );
} );
