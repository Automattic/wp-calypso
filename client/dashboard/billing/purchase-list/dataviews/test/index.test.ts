/**
 * @vitest-environment jsdom
 */
import { filterSortAndPaginate } from '@wordpress/dataviews';
import { DEFAULT_VIEW, getFields } from '..';
import type { Purchase } from '@automattic/api-core';

const createPurchase = ( ID: number, overrides: Partial< Purchase > = {} ): Purchase =>
	( {
		ID,
		is_past_first_auto_renew_attempt_date: false,
		might_still_auto_renew: true,
		...overrides,
	} ) as Purchase;

describe( 'getFields', () => {
	test( 'filters to purchases whose failed renewal payment will be retried', () => {
		const purchases = [
			createPurchase( 1 ),
			createPurchase( 2, { is_past_first_auto_renew_attempt_date: true } ),
			createPurchase( 3, {
				is_past_first_auto_renew_attempt_date: true,
				might_still_auto_renew: false,
			} ),
		];
		const fields = getFields( { sites: [], paymentMethods: [], transferredPurchases: [] } );

		const { data } = filterSortAndPaginate(
			purchases,
			{
				...DEFAULT_VIEW,
				filters: [ { field: 'renewalPayment', operator: 'is', value: 'failed' } ],
			},
			fields
		);

		expect( data.map( ( purchase ) => purchase.ID ) ).toEqual( [ 2 ] );
	} );

	test.each( [ 'asc', 'desc' ] as const )(
		'sorts by the date each purchase shows, %s, with undated purchases last',
		( direction ) => {
			const purchases = [
				createPurchase( 1, { expiry_status: 'included', expiry_date: '2026-01-01' } ),
				createPurchase( 2, { expiry_status: 'manual-renew', expiry_date: '2027-12-01' } ),
				// Renews a month before it expires, so it sorts by its renewal date.
				createPurchase( 3, {
					expiry_status: 'active',
					renew_date: '2026-11-01',
					expiry_date: '2027-12-15',
				} ),
				createPurchase( 4, { expiry_status: 'manual-renew', expiry_date: '2026-12-01' } ),
			];
			const fields = getFields( { sites: [], paymentMethods: [], transferredPurchases: [] } );

			const { data } = filterSortAndPaginate(
				purchases,
				{ ...DEFAULT_VIEW, sort: { field: 'status', direction } },
				fields
			);

			expect( data.map( ( purchase ) => purchase.ID ) ).toEqual(
				direction === 'asc' ? [ 3, 4, 2, 1 ] : [ 2, 4, 3, 1 ]
			);
		}
	);

	test( 'lists the soonest renewal first by default', () => {
		expect( DEFAULT_VIEW.sort ).toEqual( { field: 'status', direction: 'asc' } );
	} );
} );
