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
import '../../../../../../../../domains/domain-glue-records/edit';

describe( '/domains/$domainName/glue-records/edit/$nameServer', () => {
	beforeEach( () => {
		mockPreferences();
		mockDomain();
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/domains/glue-records/example.com/' )
			.query( true )
			.reply( 200, [ { nameserver: 'ns1.example.com', ip_addresses: [ '192.0.2.1' ] } ] );
	} );

	test( 'renders', async () => {
		await renderRoute( '/domains/example.com/glue-records/edit/ns1.example.com' );

		expect( await screen.findByRole( 'heading', { name: 'Edit glue record' } ) ).toBeVisible();
	} );
} );
