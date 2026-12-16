/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockDomain, renderRoute, testDomain } from '../../../../../../../test-utils/render-route';
import '..';

describe( '/domains/$domainName/forwarding/add', () => {
	beforeEach( () => {
		mockDomain();
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/sites/all/domain/${ testDomain.domain }/redirects` )
			.query( true )
			.reply( 200, [] );
	} );

	test( 'renders', async () => {
		renderRoute( `/domains/${ testDomain.domain }/forwarding/add` );

		expect( await screen.findByRole( 'heading', { name: 'Add forwarding' } ) ).toBeVisible();
	} );
} );
