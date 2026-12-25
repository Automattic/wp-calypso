import { setPurchaseAutoRenew } from '@automattic/api-core';
import { mutationOptions } from '@tanstack/react-query';
import { userPurchasesQuery } from './billing-purchase-list';
import { queryClient } from './query-client';

export const userPurchaseSetAutoRenewQuery = () =>
	mutationOptions( {
		mutationFn: ( { purchaseId, autoRenew }: { purchaseId: number; autoRenew: boolean } ) =>
			setPurchaseAutoRenew( purchaseId, autoRenew ),
		// Stay pending until the purchases are refetched, so callers don't show the old
		// auto-renew state in between.
		onSuccess: () => queryClient.invalidateQueries( userPurchasesQuery() ),
	} );
