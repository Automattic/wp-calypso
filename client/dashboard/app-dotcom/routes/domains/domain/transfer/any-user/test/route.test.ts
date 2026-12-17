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

describe( '/domains/$domainName/transfer/any-user', () => {
	beforeEach( () => {
		mockDomain();
		nock( 'https://public-api.wordpress.com' )
			.get(
				`/rest/v1.1/sites/${ testSite.ID }/domains/${ testDomain.domain }/transfer-to-any-user`
			)
			.query( true )
			.reply( 200, {} );
	} );

	test( 'renders', async () => {
		renderRoute( `/domains/${ testDomain.domain }/transfer/any-user` );

		expect(
			await screen.findByRole( 'heading', { name: 'Transfer to another user' } )
		).toBeVisible();
	} );
} );
