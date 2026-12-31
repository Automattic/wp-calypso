import { QueryClient, dehydrate } from '@tanstack/react-query';
import nock from 'nock';
import { dehydrateOptions } from '../dehydrate-options';
import { readShareCodeQuery } from '../reader-share-codes';

describe( 'readShareCodeQuery', () => {
	// A share code names the person who shared, so it must never reach localStorage.
	it( 'keeps the share code out of the persisted cache', async () => {
		nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/me/share-codes/new', { blog_id: 11, post_id: 22 } )
			.reply( 200, { code: 'Zx9_abcDEF0123456789ab' } );
		const queryClient = new QueryClient();

		await queryClient.fetchQuery( readShareCodeQuery( 11, 22 ) );

		expect( JSON.stringify( dehydrate( queryClient, dehydrateOptions ) ) ).not.toContain(
			'Zx9_abcDEF0123456789ab'
		);
	} );
} );
