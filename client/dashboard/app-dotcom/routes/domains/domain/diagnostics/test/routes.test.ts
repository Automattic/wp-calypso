/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockPreferences, mockDomain, renderRoute } from '../../../../test-utils/render-route';
import '../../../../../../domains/domain-diagnostics';

describe( '/domains/$domainName/diagnostics', () => {
	beforeEach( () => {
		mockPreferences();
		mockDomain();
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/domains/diagnostics/example.com/' )
			.query( true )
			.reply( 200, {} );
	} );

	test( 'renders', async () => {
		await renderRoute( '/domains/example.com/diagnostics' );

		expect( await screen.findByRole( 'heading', { name: 'Diagnostics' } ) ).toBeVisible();
	} );
} );
