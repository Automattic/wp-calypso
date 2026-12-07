/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockPreferences, mockDomain, renderRoute } from '../../../../test-utils/render-route';
import '../../../../../../domains/domain-security';

describe( '/domains/$domainName/security', () => {
	beforeEach( () => {
		mockPreferences();
		mockDomain();
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/domains/ssl/example.com/' )
			.query( true )
			.reply( 200, { data: {} } );
	} );

	test( 'renders', async () => {
		await renderRoute( '/domains/example.com/security' );

		expect( await screen.findByRole( 'heading', { name: 'Security' } ) ).toBeVisible();
	} );
} );
