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
} from '../../../../test-utils/render-route';
import '../../../../../../domains/domain-contact-verification';

describe( '/domains/$domainName/contact-verification', () => {
	beforeEach( () => {
		mockPreferences();
		mockDomain( { ...testDomain, nominet_pending_contact_verification_request: true } );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/domains/example.com/whois' )
			.query( true )
			.reply( 200, [
				{ type: 'registrant', fname: 'Test', lname: 'User', phone: '+1.5555550100' },
			] );
	} );

	test( 'renders', async () => {
		await renderRoute( '/domains/example.com/contact-verification' );

		expect( await screen.findByRole( 'heading', { name: 'Contact verification' } ) ).toBeVisible();
	} );
} );
