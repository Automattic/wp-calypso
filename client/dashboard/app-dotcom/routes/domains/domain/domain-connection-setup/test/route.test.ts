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

describe( '/domains/$domainName/domain-connection-setup', () => {
	let setupInfoRequests: string[];

	beforeEach( () => {
		setupInfoRequests = [];
		mockPreferences();
		mockDomain();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.1/domains/example.com/mapping-setup-info/1' )
			.query( true )
			.reply( ( uri ) => {
				setupInfoRequests.push( uri );
				return [ 200, {} ];
			} );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/domains/example.com/mapping-status' )
			.query( true )
			.reply( 200, { mode: null } );
	} );

	test( 'renders', async () => {
		renderRoute( '/domains/example.com/domain-connection-setup' );

		expect(
			await screen.findByRole( 'heading', { name: 'Connect your domain name' } )
		).toBeVisible();
	} );

	test( 'loads the connection setup info once', async () => {
		renderRoute( '/domains/example.com/domain-connection-setup' );

		await screen.findByRole( 'heading', { name: 'Connect your domain name' } );
		expect( setupInfoRequests ).toHaveLength( 1 );
	} );
} );
