/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockDomain, renderRoute, testDomain } from '../../../../../../../test-utils/render-route';
import '..';

describe( '/domains/$domainName/dns/edit', () => {
	beforeEach( () => {
		mockDomain();
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/domains/${ testDomain.domain }/dns` )
			.query( true )
			.reply( 200, {
				records: [
					{ id: 'A-1', type: 'A', name: '@', data: '192.0.2.1', domain: testDomain.domain },
				],
			} );
	} );

	test( 'renders', async () => {
		renderRoute( `/domains/${ testDomain.domain }/dns/edit?recordId=A-1` );

		expect( await screen.findByRole( 'heading', { name: 'Edit DNS record' } ) ).toBeVisible();
	} );
} );
