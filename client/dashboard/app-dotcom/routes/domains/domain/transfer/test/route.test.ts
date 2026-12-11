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

describe( '/domains/$domainName/transfer', () => {
	beforeEach( () => {
		mockPreferences();
		mockDomain();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/domains/example.com/whois' )
			.query( true )
			.reply( 200, [] );
	} );

	test( 'renders', async () => {
		renderRoute( '/domains/example.com/transfer' );

		expect( await screen.findByRole( 'heading', { name: 'Transfer' } ) ).toBeVisible();
	} );
} );
