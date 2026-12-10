import { fetchLatestAtomicTransfer, initiateAtomicTransfer } from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';
import { queryClient } from './query-client';
import type { InitiateAtomicTransferParams } from '@automattic/api-core';

export const siteLatestAtomicTransferQuery = ( siteId: number ) =>
	queryOptions( {
		queryKey: [ 'site', siteId, 'atomic', 'transfers', 'latest' ],
		queryFn: () => fetchLatestAtomicTransfer( siteId ),
	} );

export const siteAtomicTransferInitiateMutation = ( siteId: number ) =>
	mutationOptions( {
		meta: { statId: 'site-atomic-xfer-initiate' },
		mutationFn: ( params: InitiateAtomicTransferParams ) =>
			initiateAtomicTransfer( siteId, params ),
		onSuccess: () =>
			queryClient.invalidateQueries( {
				queryKey: siteLatestAtomicTransferQuery( siteId ).queryKey,
			} ),
	} );
