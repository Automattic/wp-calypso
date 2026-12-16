/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockDomain, renderRoute, testDomain } from '../../../../../../test-utils/render-route';
import '..';

describe( '/domains/$domainName/security', () => {
	beforeEach( () => {
		mockDomain();
	} );

	test( 'renders', async () => {
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/domains/ssl/${ testDomain.domain }/` )
			.query( true )
			.reply( 200, { data: {} } );

		renderRoute( `/domains/${ testDomain.domain }/security` );

		expect( await screen.findByRole( 'heading', { name: 'Security' } ) ).toBeVisible();
	} );

	test( 'renders when the domain has no certificate data yet', async () => {
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/domains/ssl/${ testDomain.domain }/` )
			.query( true )
			.reply( 404, { error: 'no_certificate_data_found', message: 'Not found' } );

		renderRoute( `/domains/${ testDomain.domain }/security` );

		expect( await screen.findByRole( 'heading', { name: 'Security' } ) ).toBeVisible();
	} );
} );
