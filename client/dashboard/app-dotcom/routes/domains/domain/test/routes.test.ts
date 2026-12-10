/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockDomain,
	mockPreferences,
	mockSite,
	renderRoute,
	testSite,
} from '../../../../../test-utils/render-route';
import '..';
import '../error';

describe( '/domains/$domainName', () => {
	beforeEach( () => {
		mockPreferences();
		mockDomain();
		mockSite();
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/emails/accounts/example.com/mailboxes` )
			.query( true )
			.reply( 200, { accounts: [] } );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/domains/diagnostics/example.com/' )
			.query( true )
			.reply( 200, {} );
	} );

	test( 'renders', async () => {
		renderRoute( '/domains/example.com' );

		expect( await screen.findByRole( 'heading', { level: 1 } ) ).toHaveTextContent( 'example.com' );
	} );
} );
