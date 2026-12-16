/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockDomain, renderRoute, testDomain } from '../../../../../../test-utils/render-route';
import '..';

describe( '/domains/$domainName/diagnostics', () => {
	beforeEach( () => {
		mockDomain();
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/domains/diagnostics/${ testDomain.domain }/` )
			.query( true )
			.reply( 200, {} );
	} );

	test( 'renders', async () => {
		renderRoute( `/domains/${ testDomain.domain }/diagnostics` );

		expect( await screen.findByRole( 'heading', { name: 'Diagnostics' } ) ).toBeVisible();
	} );
} );
