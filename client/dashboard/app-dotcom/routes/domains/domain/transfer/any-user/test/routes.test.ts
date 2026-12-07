/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockPreferences, mockDomain, renderRoute } from '../../../../../test-utils/render-route';
import '../../../../../../../domains/domain-transfer/transfer-domain-to-any-user';

describe( '/domains/$domainName/transfer/any-user', () => {
	beforeEach( () => {
		mockPreferences();
		mockDomain();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/sites/1/domains/example.com/transfer-to-any-user' )
			.query( true )
			.reply( 200, {} );
	} );

	test( 'renders', async () => {
		await renderRoute( '/domains/example.com/transfer/any-user' );

		expect(
			await screen.findByRole( 'heading', { name: 'Transfer to another user' } )
		).toBeVisible();
	} );
} );
