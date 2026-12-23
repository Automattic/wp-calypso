/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockDomain,
	mockMailboxAccounts,
	mockSite,
	renderRoute,
	testDomain,
} from '../../../../../test-utils/render-route';
import '..';
import '../error';

describe( '/domains/$domainName', () => {
	beforeEach( () => {
		mockDomain();
		mockSite();
		mockMailboxAccounts();
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/domains/${ testDomain.domain }/email` )
			.query( true )
			.reply( 200, { forwards: [], max_forwards: 100 } );
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/domains/diagnostics/${ testDomain.domain }/` )
			.query( true )
			.reply( 200, {} );
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/sites/all/domain/${ testDomain.domain }/redirects` )
			.query( true )
			.reply( 200, [] );
	} );

	test( 'renders', async () => {
		renderRoute( `/domains/${ testDomain.domain }` );

		expect( await screen.findByRole( 'heading', { level: 1 } ) ).toHaveTextContent(
			testDomain.domain
		);
	} );
} );
