/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockPreferences,
	mockDomain,
	renderRoute,
	testDomain,
} from '../../../../../../test-utils/render-route';
import '..';
import type { Domain } from '@automattic/api-core';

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

	test( 'renders the pending certificate card when the domain has no certificate data', async () => {
		mockDomain( { ...testDomain, ssl_status: 'pending' } as Domain );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/domains/ssl/example.com/' )
			.query( true )
			.reply( 404, {
				error: 'no_certificate_data_found',
				message:
					"Sorry, we weren't able to provision the certificate. Please verify your DNS configuration and try again",
			} );

		renderRoute( '/domains/example.com/security' );

		expect( await screen.findByRole( 'heading', { name: 'Security' } ) ).toBeVisible();
		expect( await screen.findByText( 'SSL pending' ) ).toBeVisible();
		expect( screen.queryByText( '500 Error' ) ).not.toBeInTheDocument();
	} );

	test( 'shows the newly registered message when a newly registered domain has no certificate data', async () => {
		mockDomain( { ...testDomain, ssl_status: 'newly_registered' } as Domain );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/domains/ssl/example.com/' )
			.query( true )
			.reply( 404, { error: 'no_certificate_data_found', message: 'Not found' } );

		renderRoute( '/domains/example.com/security' );

		expect( await screen.findByText( 'SSL pending' ) ).toBeVisible();
		expect( screen.getByText( /newly registered domain is almost ready/ ) ).toBeVisible();
		expect( screen.queryByText( /issue with your certificate/ ) ).not.toBeInTheDocument();
	} );
} );
