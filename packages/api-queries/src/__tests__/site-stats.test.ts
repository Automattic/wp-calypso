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

	it( 'reads views and visitors by column name, whatever their order, counting a missing value as zero', async () => {
		vi.mocked( fetchSiteDailyVisits ).mockResolvedValue( {
			fields: [ 'period', 'visitors', 'views' ],
			data: [
				[ '2026-12-07', 2, 30 ],
				[ '2026-12-08', 4, 50 ],
				[ '2026-12-09', 6 ],
			],
		} );

		await expect( queryClient.fetchQuery( siteDailyVisitsQuery( 1, 3 ) ) ).resolves.toEqual( {
			views: [ 30, 50, 0 ],
			visitors: [ 2, 4, 6 ],
		} );
	} );

	it( 'counts the days before the first row as zero', async () => {
		vi.mocked( fetchSiteDailyVisits ).mockResolvedValue( {
			fields: [ 'period', 'views', 'visitors' ],
			data: [ [ '2026-12-09', 50, 5 ] ],
		} );

		await expect( queryClient.fetchQuery( siteDailyVisitsQuery( 1, 3 ) ) ).resolves.toEqual( {
			views: [ 0, 0, 50 ],
			visitors: [ 0, 0, 5 ],
		} );
	} );

	it( 'fails rather than drawing zeros when a column is missing', async () => {
		vi.mocked( fetchSiteDailyVisits ).mockResolvedValue( {
			fields: [ 'period', 'views' ],
			data: [ [ '2026-12-09', 50 ] ],
		} );

		await expect( queryClient.fetchQuery( siteDailyVisitsQuery( 1, 1 ) ) ).rejects.toThrow(
			'Missing stats column: visitors'
		);
	} );
} );
