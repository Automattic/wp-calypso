import nock from 'nock';
import { fetchQrCodeAppLoginStatus } from '../fetchers';

function mockStatus( body: object ) {
	nock( 'https://public-api.wordpress.com' )
		.get( '/wpcom/v2/auth/qr-code-app/status' )
		.query( ( query ) => query.token === 'TOKEN' )
		.reply( 200, body );
}

describe( 'fetchQrCodeAppLoginStatus', () => {
	afterEach( () => nock.cleanAll() );

	test( 'returns a known status', async () => {
		mockStatus( { status: 'scanned', numbers: [ 3, 7, 11 ], device: 'Pixel 7' } );

		await expect( fetchQrCodeAppLoginStatus( 'TOKEN' ) ).resolves.toEqual( {
			status: 'scanned',
			numbers: [ 3, 7, 11 ],
			device: 'Pixel 7',
		} );
	} );

	test( 'throws on an unknown status', async () => {
		mockStatus( { status: 'cancelled' } );

		await expect( fetchQrCodeAppLoginStatus( 'TOKEN' ) ).rejects.toThrow(
			/Unrecognized.*cancelled/
		);
	} );

	test( 'throws when the status is missing', async () => {
		mockStatus( { foo: 'bar' } );

		await expect( fetchQrCodeAppLoginStatus( 'TOKEN' ) ).rejects.toThrow( /Unrecognized/ );
	} );
} );
