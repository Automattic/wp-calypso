import {
	cancelAndRefundPurchase,
	extendPurchaseWithFreeMonth,
	fetchCancellationFeatures,
	hasExtendedPurchase,
	removePurchase,
} from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';
import { userPurchasesQuery } from './billing-purchase-list';
import { queryClient } from './query-client';
import type { PurchaseCancelOptions, PurchaseDowngradeOptions } from '@automattic/api-core';

/**
 * TanStack Query options for fetching features lost when cancelling or
 * downgrading a purchase.
 *
 * Pass `targetProductSlug` to scope the result to the feature delta between
 * the current plan and a specific target plan (e.g. when showing a downgrade
 * confirmation). Without it, all cancellation features for the current plan
 * are returned.
 *
 * `variant` is an A/B experiment parameter; leave it as the default
 * `'control'` unless you are explicitly running an experiment.
 */
export const purchaseCancelFeaturesQuery = (
	purchaseId: number,
	variant: 'control' | 'treatment' = 'treatment',
	targetProductSlug?: string
) =>
	queryOptions( {
		queryKey: [ 'upgrades', purchaseId, 'cancel-features', variant, targetProductSlug ],
		queryFn: () => fetchCancellationFeatures( purchaseId, variant, targetProductSlug ),
	} );

export const hasPurchaseBeenExtendedQuery = ( purchaseId: number ) =>
	queryOptions( {
		queryKey: [ 'upgrades', purchaseId, 'has-extended' ],
		queryFn: () => hasExtendedPurchase( purchaseId ),
	} );

export const removePurchaseMutation = () =>
	mutationOptions( {
		meta: { statId: 'purch-remove' },
		mutationFn: removePurchase,
		onSuccess: () => {
			queryClient.invalidateQueries( userPurchasesQuery() );
		},
	} );

export const cancelAndRefundPurchaseMutation = () =>
	mutationOptions( {
		meta: { statId: 'purch-cancel-refund' },
		mutationFn: ( params: {
			purchaseId: number;
			options: PurchaseCancelOptions | PurchaseDowngradeOptions;
		} ) => cancelAndRefundPurchase( params.purchaseId, params.options ),
		onSuccess: () => {
			queryClient.invalidateQueries( userPurchasesQuery() );
		},
	} );

export const extendPurchaseWithFreeMonthMutation = () =>
	mutationOptions( {
		meta: { statId: 'purch-free-month-extend' },
		mutationFn: ( purchaseId: number ) => extendPurchaseWithFreeMonth( purchaseId ),
		onSuccess: () => {
			queryClient.invalidateQueries( userPurchasesQuery() );
		},
	} );
