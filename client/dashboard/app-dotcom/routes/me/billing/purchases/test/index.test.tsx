/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import nock from 'nock';
import { render } from '../../../../../../test-utils';
import BillingPurchasesScreen from '../index';

const API = 'https://public-api.wordpress.com';

function mockRequests( purchases: object[] ) {
	nock( API )
		.get( '/rest/v1.2/upgrades' )
		.query( ( query ) => ! query.type )
		.reply( 200, purchases );
	nock( API ).get( '/rest/v1.2/upgrades' ).query( { type: 'transferred' } ).reply( 200, [] );
	nock( API ).get( '/rest/v1.2/me/sites' ).query( true ).reply( 200, { sites: [] } );
	nock( API ).get( '/rest/v1.2/all-domains' ).query( true ).reply( 200, { domains: [] } );
	nock( API ).get( '/rest/v1.2/me/payment-methods' ).query( true ).reply( 200, [] );
	nock( API )
		.get( '/rest/v1.1/me/preferences' )
		.query( true )
		.reply( 200, { calypso_preferences: {} } )
		.persist();
}

describe( '<BillingPurchasesScreen>', () => {
	test( 'shows the customer’s purchases', async () => {
		mockRequests( [ { ID: '6', product_name: 'Personal', product_type: 'bundle' } ] );

		render( <BillingPurchasesScreen /> );

		expect( await screen.findByText( 'Personal' ) ).toBeVisible();
	} );
} );
