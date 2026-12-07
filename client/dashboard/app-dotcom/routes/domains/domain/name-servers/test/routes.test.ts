/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockPreferences, mockDomain, renderRoute } from '../../../../test-utils/render-route';
import '../../../../../../domains/name-servers';
import '../../../../../../domains/name-servers/error';

describe( '/domains/$domainName/name-servers', () => {
	beforeEach( () => {
		mockPreferences();
		mockDomain();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/domains/example.com/nameservers' )
			.query( true )
			.reply( 200, {
				nameservers: [ 'ns1.wordpress.com', 'ns2.wordpress.com' ],
				is_using_default_nameservers: true,
				default_nameservers: [ 'ns1.wordpress.com', 'ns2.wordpress.com' ],
			} );
	} );

	test( 'renders', async () => {
		await renderRoute( '/domains/example.com/name-servers' );

		expect( await screen.findByRole( 'heading', { name: 'Name servers' } ) ).toBeVisible();
	} );
} );
