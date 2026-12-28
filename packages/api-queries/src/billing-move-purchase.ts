import {
	fetchPurchaseSiteTransferPreview,
	fetchPurchaseSiteTransferTargets,
	transferPurchaseToSite,
} from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';
import { userPurchasesQuery } from './billing-purchase-list';
import { queryClient } from './query-client';
import { sitesQueryKey } from './site-list';
import type { SiteTransferRequest } from '@automattic/api-core';

/**
 * What moving a purchase to another site would do. The preview carries a state
 * token that the transfer must send back, so it is never served from a stale
 * cache entry.
 */
export const purchaseSiteTransferPreviewQuery = ( purchaseId: number, targetBlogId: number ) =>
	queryOptions( {
		queryKey: [ 'upgrades', purchaseId, 'site-transfer-preview', targetBlogId ],
		queryFn: () => fetchPurchaseSiteTransferPreview( purchaseId, targetBlogId ),
		staleTime: 0,
		gcTime: 0,
	} );

/**
 * Why a purchase can't move to any site, or else why it can't move to each of
 * the given sites, at most `SITE_TRANSFER_MAX_TARGETS` of them.
 */
export const purchaseSiteTransferTargetsQuery = ( purchaseId: number, targetBlogIds: number[] ) =>
	queryOptions( {
		queryKey: [ 'upgrades', purchaseId, 'site-transfer-targets', targetBlogIds ],
		queryFn: () => fetchPurchaseSiteTransferTargets( purchaseId, targetBlogIds ),
	} );

export const purchaseSiteTransferMutation = ( purchaseId: number ) =>
	mutationOptions( {
		meta: { statId: 'purch-site-transfer' },
		mutationFn: ( request: SiteTransferRequest ) => transferPurchaseToSite( purchaseId, request ),
		onSuccess: () => {
			// Purchases, plans and domains all change site, so refresh everything
			// that reports which site has what.
			queryClient.invalidateQueries( userPurchasesQuery() );
			queryClient.invalidateQueries( { queryKey: sitesQueryKey } );
			queryClient.invalidateQueries( { queryKey: [ 'site-by-id' ] } );
			queryClient.invalidateQueries( { queryKey: [ 'site-by-slug' ] } );
			queryClient.invalidateQueries( { queryKey: [ 'site' ] } );
			queryClient.invalidateQueries( { queryKey: [ 'domains' ] } );
		},
	} );
