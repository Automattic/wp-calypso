/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockDomain, renderRoute, testDomain } from '../../../../../../test-utils/render-route';
import '..';

describe( '/domains/$domainName/contact-verification', () => {
	beforeEach( () => {
		mockDomain( { ...testDomain, nominet_pending_contact_verification_request: true } );
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/domains/${ testDomain.domain }/whois` )
			.query( true )
			.reply( 200, [
				{ type: 'registrant', fname: 'Test', lname: 'User', phone: '+1.5555550100' },
			] );
	} );

	test( 'renders', async () => {
		renderRoute( `/domains/${ testDomain.domain }/contact-verification` );

		expect( await screen.findByRole( 'heading', { name: 'Contact verification' } ) ).toBeVisible();
	} );
} );
