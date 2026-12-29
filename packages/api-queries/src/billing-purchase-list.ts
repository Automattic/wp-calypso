import {
	fetchSitePurchases,
	fetchUserPurchases,
	fetchUserTransferredPurchases,
} from '@automattic/api-core';
import { queryOptions } from '@tanstack/react-query';

export const userPurchasesQuery = () =>
	queryOptions( {
		queryKey: [ 'upgrades' ],
		queryFn: () => fetchUserPurchases(),
		meta: { persist: false },
	} );

export function userTransferredPurchasesQuery() {
	return queryOptions( {
		queryKey: [ 'upgrades', 'transferred' ],
		queryFn: () => fetchUserTransferredPurchases(),
		meta: { persist: false },
	} );
}

export const sitePurchasesQuery = ( siteId: number ) =>
	queryOptions( {
		queryKey: [ 'upgrades', 'site', siteId ],
		queryFn: () => fetchSitePurchases( siteId ),
	} );
