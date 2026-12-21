/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockDomain, renderRoute, testDomain } from '../../../../../../test-utils/render-route';
import '..';

describe( '/domains/$domainName/dns', () => {
	beforeEach( () => {
		mockDomain();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/rest/v1.1/domains/${ testDomain.domain }/dns` )
			.query( true )
			.reply( 200, { records: [] } );
	} );

	test( 'renders', async () => {
		renderRoute( `/domains/${ testDomain.domain }/dns` );

		expect( await screen.findByRole( 'heading', { name: 'DNS records' } ) ).toBeVisible();
	} );
} );
