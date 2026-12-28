import { fetchPurchase } from '@automattic/api-core';
import { queryOptions } from '@tanstack/react-query';

export const purchaseQuery = ( purchaseId: number ) =>
	queryOptions( {
		queryKey: [ 'upgrades', purchaseId ],
		queryFn: () => fetchPurchase( purchaseId ),
		meta: { persist: false },
	} );
