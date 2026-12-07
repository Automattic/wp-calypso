/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockPreferences, mockDomain, renderRoute } from '../../../../test-utils/render-route';
import '../../../../../../domains/domain-connection-setup';

describe( '/domains/$domainName/domain-connection-setup', () => {
	beforeEach( () => {
		mockPreferences();
		mockDomain();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.1/domains/example.com/mapping-setup-info/1' )
			.query( true )
			.reply( 200, {} );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/domains/example.com/mapping-status' )
			.query( true )
			.reply( 200, { mode: null } );
	} );

	test( 'renders', async () => {
		await renderRoute( '/domains/example.com/domain-connection-setup' );

		expect(
			await screen.findByRole( 'heading', { name: 'Connect your domain name' } )
		).toBeVisible();
	} );
} );
