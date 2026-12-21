/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockDomain, renderRoute, testDomain } from '../../../../../../test-utils/render-route';
import '..';
import '../error';

describe( '/domains/$domainName/glue-records', () => {
	beforeEach( () => {
		mockDomain();
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/domains/glue-records/${ testDomain.domain }/` )
			.query( true )
			.reply( 200, [] );
	} );

	test( 'renders', async () => {
		renderRoute( `/domains/${ testDomain.domain }/glue-records` );

		expect( await screen.findByRole( 'heading', { name: 'Glue records' } ) ).toBeVisible();
	} );
} );
