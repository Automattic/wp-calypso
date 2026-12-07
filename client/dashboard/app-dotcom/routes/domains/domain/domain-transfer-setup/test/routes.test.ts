/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockPreferences, mockDomain, renderRoute } from '../../../../test-utils/render-route';
import '../../../../../../domains/domain-connection-setup/legacy-transfer-setup';

describe( '/domains/$domainName/domain-transfer-setup', () => {
	beforeEach( () => {
		mockPreferences();
		mockDomain();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.3/domains/example.com/is-available' )
			.query( true )
			.reply( 200, {} );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/domains/example.com/inbound-transfer-status' )
			.query( true )
			.reply( 200, {} );
	} );

	test( 'renders', async () => {
		await renderRoute( '/domains/example.com/domain-transfer-setup' );

		expect(
			await screen.findByRole( 'heading', { name: 'Domain name transfer setup' } )
		).toBeVisible();
	} );
} );
