import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import nock from 'nock';
import { wpcomGiftClaimQuery, wpcomGiftQuery } from '../gifts';

const BASE = 'https://public-api.wordpress.com';

function createClient() {
	return new QueryClient( { defaultOptions: { queries: { retry: 3, retryDelay: 0 } } } );
}

describe( 'gift queries retry behavior', () => {
	afterEach( () => nock.cleanAll() );

	it.each( [
		[ 'wpcomGiftQuery', () => wpcomGiftQuery( 123 ), '/wpcom/v2/gifts/123' ],
		[
			'wpcomGiftClaimQuery',
			() => wpcomGiftClaimQuery( 123, 'abc' ),
			'/wpcom/v2/gifts/123/claim?key=abc',
		],
	] )(
		'%s skips retries on 4xx errors and retries transient 5xx errors',
		async ( _, getQuery, path ) => {
			let fourOhFourCalls = 0;
			nock( BASE )
				.get( path )
				.times( 4 )
				.reply( () => {
					fourOhFourCalls++;
					return [ 404, { code: 'gift_not_found', message: 'Not found.' } ];
				} );

			const client404 = createClient();
			const { result: notFound } = renderHook( () => useQuery( getQuery() ), {
				wrapper: ( { children }: { children: React.ReactNode } ) => (
					<QueryClientProvider client={ client404 }>{ children }</QueryClientProvider>
				),
			} );

			await waitFor( () => expect( notFound.current.isError ).toBe( true ) );
			expect( fourOhFourCalls ).toBe( 1 );
			nock.cleanAll();

			nock( BASE ).get( path ).reply( 500, { code: 'internal_error', message: 'Boom.' } );
			nock( BASE ).get( path ).reply( 200, { is_claimed: false } );

			const client500 = createClient();
			const { result: recovered } = renderHook( () => useQuery( getQuery() ), {
				wrapper: ( { children }: { children: React.ReactNode } ) => (
					<QueryClientProvider client={ client500 }>{ children }</QueryClientProvider>
				),
			} );

			await waitFor( () => expect( recovered.current.isSuccess ).toBe( true ) );
			expect( recovered.current.data ).toEqual( { is_claimed: false } );
		}
	);
} );
