/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockPreferences,
	mockDomain,
	renderRoute,
} from '../../../../../../test-utils/render-route';
import '..';

describe( '/domains/$domainName/security', () => {
	beforeEach( () => {
		mockPreferences();
	} );

	test( 'renders', async () => {
		mockDomain();
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/domains/ssl/example.com/' )
			.query( true )
			.reply( 200, { data: {} } );

		renderRoute( '/domains/example.com/security' );

		expect( await screen.findByRole( 'heading', { name: 'Security' } ) ).toBeVisible();
	} );

	test( 'renders when the domain has no certificate data yet', async () => {
		mockDomain();
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/domains/ssl/example.com/' )
			.query( true )
			.reply( 404, { error: 'no_certificate_data_found', message: 'Not found' } );

		renderRoute( '/domains/example.com/security' );

		expect( await screen.findByRole( 'heading', { name: 'Security' } ) ).toBeVisible();
	} );
} );
