/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockDomain, renderRoute, testDomain } from '../../../../../../test-utils/render-route';
import '..';

describe( '/domains/$domainName/domain-transfer-setup', () => {
	beforeEach( () => {
		mockDomain();
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.3/domains/${ testDomain.domain }/is-available` )
			.query( true )
			.reply( 200, {} );
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/domains/${ testDomain.domain }/inbound-transfer-status` )
			.query( true )
			.reply( 200, {} );
	} );

	test( 'renders', async () => {
		renderRoute( `/domains/${ testDomain.domain }/domain-transfer-setup` );

		expect(
			await screen.findByRole( 'heading', { name: 'Domain name transfer setup' } )
		).toBeVisible();
	} );
} );
