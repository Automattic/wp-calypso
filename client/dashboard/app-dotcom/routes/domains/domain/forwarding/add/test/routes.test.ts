/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockPreferences, mockDomain, renderRoute } from '../../../../../test-utils/render-route';
import '../../../../../../../domains/domain-forwarding/add';

describe( '/domains/$domainName/forwarding/add', () => {
	beforeEach( () => {
		mockPreferences();
		mockDomain();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/sites/all/domain/example.com/redirects' )
			.query( true )
			.reply( 200, [] );
	} );

	test( 'renders', async () => {
		await renderRoute( '/domains/example.com/forwarding/add' );

		expect( await screen.findByRole( 'heading', { name: 'Add forwarding' } ) ).toBeVisible();
	} );
} );
