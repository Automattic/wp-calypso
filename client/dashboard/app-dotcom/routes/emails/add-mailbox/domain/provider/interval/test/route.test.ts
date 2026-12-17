/**
 * @vitest-environment jsdom
 */

import { randomUUID } from 'node:crypto';
import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockDomain,
	mockMailboxAccounts,
	mockSite,
	renderRoute,
	testDomain,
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
		mockDomain();
		mockSite();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/rest/v1.1/sites/${ testSite.ID }/products` )
			.query( true )
			.reply( 200, {} );
		mockMailboxAccounts();
	} );

	test( 'renders', async () => {
		renderRoute( `/emails/add-mailbox/${ testDomain.domain }/titan/annually` );

		expect(
			await screen.findByRole( 'heading', { name: 'Add Professional Email' } )
		).toBeVisible();
	} );
} );
