/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockPreferences, mockDomain, renderRoute } from '../../../../../test-utils/render-route';
import '../../../../../../../domains/domain-transfer/transfer-domain-to-other-site';

describe( '/domains/$domainName/transfer/other-site', () => {
	beforeEach( () => {
		mockPreferences();
		mockDomain();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/me/sites' )
			.query( true )
			.reply( 200, { sites: [] } );
	} );

	test( 'renders', async () => {
		await renderRoute( '/domains/example.com/transfer/other-site' );

		expect(
			await screen.findByRole( 'heading', { name: 'Attach to another site' } )
		).toBeVisible();
	} );
} );
