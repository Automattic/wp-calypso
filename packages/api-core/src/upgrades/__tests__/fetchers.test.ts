import nock from 'nock';
import { fetchUserTransferredPurchases, hasExtendedPurchase } from '../fetchers';

const BASE = 'https://public-api.wordpress.com';

afterEach( () => nock.cleanAll() );

describe( 'hasExtendedPurchase', () => {
	test( 'returns the has_extended flag', async () => {
		nock( BASE ).get( '/wpcom/v2/upgrades/123/has-extended' ).reply( 200, { has_extended: false } );

		expect( await hasExtendedPurchase( 123 ) ).toBe( false );
	} );
} );

describe( 'fetchUserTransferredPurchases', () => {
	test( 'leaves out inactive purchases', async () => {
		nock( BASE )
			.get( '/rest/v1.2/me/purchases/transferred' )
			.reply( 200, [
				{ ID: '1', subscription_status: 'active' },
				{ ID: '2', subscription_status: 'inactive' },
			] );

		const purchases = await fetchUserTransferredPurchases();

		expect( purchases.map( ( { ID } ) => ID ) ).toEqual( [ 1 ] );
	} );
} );
