/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockDomain,
	renderRoute,
	testDomain,
} from '../../../../../../../../test-utils/render-route';
import '..';

describe( '/domains/$domainName/glue-records/edit/$nameServer', () => {
	beforeEach( () => {
		mockDomain();
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/domains/glue-records/${ testDomain.domain }/` )
			.query( true )
			.reply( 200, [ { nameserver: 'ns1.example.com', ip_addresses: [ '192.0.2.1' ] } ] );
	} );

	test( 'renders', async () => {
		renderRoute( `/domains/${ testDomain.domain }/glue-records/edit/ns1.example.com` );

		expect( await screen.findByRole( 'heading', { name: 'Edit glue record' } ) ).toBeVisible();
	} );

	test( 'fills the form with the glue record from the URL', async () => {
		renderRoute( `/domains/${ testDomain.domain }/glue-records/edit/ns1.example.com` );

		expect( await screen.findByRole( 'textbox', { name: /IP address/ } ) ).toHaveValue(
			'192.0.2.1'
		);
		expect( screen.getByText( 'ns1.example.com' ) ).toBeVisible();
	} );
} );
