import { fetchDowngradeInfo, setDelayedDowngrade } from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';
import { purchaseQuery } from './billing-purchase';
import { userPurchasesQuery } from './billing-purchase-list';
import { queryClient } from './query-client';

export const downgradeInfoQuery = ( purchaseId: number, toProductId: number ) =>
	queryOptions( {
		queryKey: [ 'upgrades', purchaseId, 'downgrade-info', toProductId ],
		queryFn: () => fetchDowngradeInfo( purchaseId, toProductId ),
	} );

export const setDelayedDowngradeMutation = () =>
	mutationOptions( {
		meta: { statId: 'purch-downgrade-delayed-set' },
		mutationFn: (
			params: { purchaseId: number } & (
				{ enabled: true; toProductId: number } | { enabled: false }
			)
		) =>
			setDelayedDowngrade(
				params.purchaseId,
				params.enabled ? { enabled: true, to_product_id: params.toProductId } : { enabled: false }
			),
		onSuccess: ( _data, params ) => {
			queryClient.invalidateQueries( userPurchasesQuery() );
			queryClient.invalidateQueries( purchaseQuery( params.purchaseId ) );
		},
	} );
