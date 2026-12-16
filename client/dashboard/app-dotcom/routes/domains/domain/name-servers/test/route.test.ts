/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockDomain,
	mockSite,
	renderRoute,
	testDomain,
} from '../../../../../../test-utils/render-route';
import '..';
import '../error';

describe( '/domains/$domainName/name-servers', () => {
	beforeEach( () => {
		mockDomain();
		mockSite();
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.2/domains/${ testDomain.domain }/nameservers` )
			.query( true )
			.reply( 200, {
				nameservers: [ 'ns1.wordpress.com', 'ns2.wordpress.com' ],
				is_using_default_nameservers: true,
				default_nameservers: [ 'ns1.wordpress.com', 'ns2.wordpress.com' ],
			} );
	} );

	test( 'renders', async () => {
		renderRoute( `/domains/${ testDomain.domain }/name-servers` );

		expect( await screen.findByRole( 'heading', { name: 'Name servers' } ) ).toBeVisible();
	} );
} );
