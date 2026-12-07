/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockPreferences, mockDomain, renderRoute } from '../../../../test-utils/render-route';
import '../../../../../../domains/domain-dns';

describe( '/domains/$domainName/dns', () => {
	beforeEach( () => {
		mockPreferences();
		mockDomain();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/domains/example.com/dns' )
			.query( true )
			.reply( 200, { records: [] } );
	} );

	test( 'renders', async () => {
		await renderRoute( '/domains/example.com/dns' );

		expect( await screen.findByRole( 'heading', { name: 'DNS records' } ) ).toBeVisible();
	} );
} );
