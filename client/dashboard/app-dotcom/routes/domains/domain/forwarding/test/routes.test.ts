/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockPreferences, mockDomain, renderRoute } from '../../../../test-utils/render-route';
import '../../../../../../domains/domain-forwarding';

describe( '/domains/$domainName/forwarding', () => {
	beforeEach( () => {
		mockPreferences();
		mockDomain();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/sites/all/domain/example.com/redirects' )
			.query( true )
			.reply( 200, [] );
	} );

	test( 'renders', async () => {
		await renderRoute( '/domains/example.com/forwarding' );

		expect( await screen.findByRole( 'heading', { name: 'Domain forwarding' } ) ).toBeVisible();
	} );
} );
