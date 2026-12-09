import { fetchSiteDailyVisits } from '@automattic/api-core';
import { vi } from 'vitest';
import { queryClient } from '../query-client';
import { siteDailyVisitsQuery } from '../site-stats';

vi.mock( '@automattic/api-core', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@automattic/api-core' ) >() ),
	fetchSiteDailyVisits: vi.fn(),
} ) );

describe( 'siteDailyVisitsQuery', () => {
	beforeEach( () => queryClient.clear() );

	it( 'reads views and visitors by column name, whatever their order', async () => {
		vi.mocked( fetchSiteDailyVisits ).mockResolvedValue( {
			fields: [ 'period', 'visitors', 'views' ],
			data: [
				[ '2026-12-08', 2, 30 ],
				[ '2026-12-09', 4, 50 ],
			],
		} );

		await expect( queryClient.fetchQuery( siteDailyVisitsQuery( 1, 2 ) ) ).resolves.toEqual( {
			views: [ 30, 50 ],
			visitors: [ 2, 4 ],
		} );
	} );

	it( 'fails when a column is missing', async () => {
		vi.mocked( fetchSiteDailyVisits ).mockResolvedValue( {
			fields: [ 'period', 'views' ],
			data: [ [ '2026-12-09', 50 ] ],
		} );

		await expect(
			queryClient.fetchQuery( { ...siteDailyVisitsQuery( 1, 1 ), retry: false } )
		).rejects.toThrow( 'Missing stats column: visitors' );
	} );
} );
