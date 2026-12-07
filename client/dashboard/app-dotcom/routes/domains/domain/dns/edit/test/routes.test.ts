/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockPreferences, mockDomain, renderRoute } from '../../../../../test-utils/render-route';
import '../../../../../../../domains/dns/edit';

describe( '/domains/$domainName/dns/edit', () => {
	beforeEach( () => {
		mockPreferences();
		mockDomain();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/domains/example.com/dns' )
			.query( true )
			.reply( 200, {
				records: [ { id: 'A-1', type: 'A', name: '@', data: '192.0.2.1', domain: 'example.com' } ],
			} );
	} );

	test( 'renders', async () => {
		await renderRoute( '/domains/example.com/dns/edit?recordId=A-1' );

		expect( await screen.findByRole( 'heading', { name: 'Edit DNS record' } ) ).toBeVisible();
	} );
} );
