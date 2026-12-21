/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockDomain,
	renderRoute,
	testDomain,
	testSite,
} from '../../../../../../../test-utils/render-route';
import '..';

describe( '/domains/$domainName/transfer/other-user', () => {
	beforeEach( () => {
		mockDomain();
		nock( 'https://public-api.wordpress.com' )
			.get(
				`/rest/v1.1/sites/${ testSite.ID }/domains/${ testDomain.domain }/transfer-to-any-user`
			)
			.query( true )
			.reply( 200, {} );
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/sites/${ testSite.ID }/users` )
			.query( true )
			.reply( 200, { users: [] } );
	} );

	test( 'renders', async () => {
		renderRoute( `/domains/${ testDomain.domain }/transfer/other-user` );

		expect(
			await screen.findByRole( 'heading', { name: 'Transfer to another user' } )
		).toBeVisible();
	} );
} );
