/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockDomain,
	mockSmsCountryCodes,
	mockSupportedCountries,
	renderRoute,
	testDomain,
} from '../../../../../test-utils/render-route';
import '..';

describe( '/domains/contact-info', () => {
	beforeEach( () => {
		mockDomain();
		mockSmsCountryCodes();
		mockSupportedCountries();
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/domains/${ testDomain.domain }/whois` )
			.query( true )
			.reply( 200, [
				{ type: 'registrant', fname: 'Test', lname: 'User', phone: '+1.5555550100' },
			] );
		nock( 'https://public-api.wordpress.com' )
			.get( /^\/rest\/v1.1\/domains\/supported-states\// )
			.query( true )
			.reply( 200, [] );
		nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/me/domain-contact-information/validate' )
			.reply( 200, { success: true } );
	} );

	test( 'renders', async () => {
		renderRoute( `/domains/contact-info?selected=${ testDomain.domain }` );

		expect(
			await screen.findByRole( 'heading', { name: 'Domain contact details' } )
		).toBeVisible();
	} );
} );
