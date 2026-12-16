/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockDomain,
	renderRoute,
	testDomain,
	testSite,
} from '../../../../../../test-utils/render-route';
import '..';

describe( '/domains/$domainName/domain-connection-setup', () => {
	beforeEach( () => {
		mockDomain();
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/domains/${ testDomain.domain }/mapping-setup-info/${ testSite.ID }` )
			.query( true )
			.reply( 200, {} );
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/domains/${ testDomain.domain }/mapping-status` )
			.query( true )
			.reply( 200, { mode: null } );
	} );

	test( 'renders', async () => {
		renderRoute( `/domains/${ testDomain.domain }/domain-connection-setup` );

		expect(
			await screen.findByRole( 'heading', { name: 'Connect your domain name' } )
		).toBeVisible();
	} );
} );
