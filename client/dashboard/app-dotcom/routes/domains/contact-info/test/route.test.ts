/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockPreferences, mockDomain, renderRoute } from '../../../../../test-utils/render-route';
import '..';

describe( '/domains/contact-info', () => {
	beforeEach( () => {
		mockPreferences();
		mockDomain();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/domains/example.com/whois' )
			.query( true )
			.reply( 200, [
				{ type: 'registrant', fname: 'Test', lname: 'User', phone: '+1.5555550100' },
			] );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/meta/sms-country-codes/' )
			.query( true )
			.reply( 200, [] );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/domains/supported-countries' )
			.query( true )
			.reply( 200, [] );
		nock( 'https://public-api.wordpress.com' )
			.get( /^\/rest\/v1.1\/domains\/supported-states\// )
			.query( true )
			.reply( 200, [] );
		nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/me/domain-contact-information/validate' )
			.reply( 200, { success: true } );
	} );

	test( 'renders', async () => {
		renderRoute( '/domains/contact-info?selected=example.com' );

		expect(
			await screen.findByRole( 'heading', { name: 'Domain contact details' } )
		).toBeVisible();
	} );
} );
