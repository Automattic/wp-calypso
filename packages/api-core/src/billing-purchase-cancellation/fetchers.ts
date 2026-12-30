import { wpcom } from '../wpcom-fetcher';
import type { UpgradesCancelFeaturesResponse } from './types';

export async function hasExtendedPurchase( purchaseId: number ): Promise< boolean > {
	const response = await wpcom.req.get( {
		path: `/upgrades/${ purchaseId }/has-extended`,
		apiNamespace: 'wpcom/v2',
	} );
	return response.has_extended;
}

/**
 * Fetches features that would be lost for a given purchase.
 *
 * GET /wpcom/v2/upgrades/{purchaseId}/cancel-features
 *
 * When `targetProductSlug` is provided, the response contains only the features
 * that exist on the current plan but not on the target plan — i.e. the delta
 * lost by downgrading. When omitted, all cancellation features for the current
 * plan are returned.
 *
 * `variant` is an A/B experiment parameter; omit it (or pass `'control'`) in
 * most contexts.
 */
export async function fetchCancellationFeatures(
	purchaseId: number,
	variant?: 'control' | 'treatment',
	targetProductSlug?: string
): Promise< UpgradesCancelFeaturesResponse > {
	return await wpcom.req.get(
		{
			path: `/upgrades/${ purchaseId }/cancel-features`,
			apiNamespace: 'wpcom/v2',
		},
		{
			...( variant && { variant } ),
			...( targetProductSlug && { target_product_slug: targetProductSlug } ),
		}
	);
}
