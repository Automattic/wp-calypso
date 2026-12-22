import { wpcom } from '../wpcom-fetcher';
import type { DowngradeInfo, Purchase, RawPurchase, UpgradesCancelFeaturesResponse } from './types';

/**
 * Some data from the purchases endpoints are currently numeric strings but we
 * are trying to transition them to numbers. Also some domain properties are
 * intended to be booleans but are actually the string "true". This function
 * provides a way to migrate safely.
 */
export function normalizePurchase( rawPurchase: RawPurchase ): Purchase {
	return {
		...rawPurchase,
		ID: parseInt( String( rawPurchase.ID ), 10 ),
		attached_to_purchase_id: rawPurchase.attached_to_purchase_id
			? parseInt( String( rawPurchase.attached_to_purchase_id ), 10 )
			: null,
		ownership_id: parseInt( String( rawPurchase.ownership_id ), 10 ),
		product_id: parseInt( String( rawPurchase.product_id ), 10 ),
		blog_id: parseInt( String( rawPurchase.blog_id ), 10 ),
		user_id: parseInt( String( rawPurchase.user_id ), 10 ),
		is_domain: Boolean( rawPurchase.is_domain ),
		is_domain_registration: Boolean( rawPurchase.is_domain_registration ),
		renew_date: rawPurchase.renew_date || undefined,
	};
}

export async function fetchUserPurchases(): Promise< Purchase[] > {
	const data = await wpcom.req.get( {
		path: '/me/purchases',
		apiVersion: '1.2',
	} );
	return data.map( normalizePurchase );
}

export async function fetchUserTransferredPurchases(): Promise< Purchase[] > {
	const data = await wpcom.req.get( {
		path: '/me/purchases/transferred',
		apiVersion: '1.2',
	} );
	// The endpoint also returns inactive purchases.
	return data
		.map( normalizePurchase )
		.filter( ( purchase: Purchase ) => purchase.subscription_status === 'active' );
}

export async function fetchSitePurchases( siteId: number | string ): Promise< Purchase[] > {
	const data = await wpcom.req.get( {
		path: `/sites/${ siteId }/purchases`,
		apiVersion: '1.2',
	} );
	return data.map( normalizePurchase );
}

export async function fetchPurchase( purchaseId: number ): Promise< Purchase > {
	const data = await wpcom.req.get( {
		path: `/upgrades/${ purchaseId }`,
		apiVersion: '1.1',
	} );
	return normalizePurchase( data );
}

export async function hasExtendedPurchase( purchaseId: number ): Promise< boolean > {
	const response = await wpcom.req.get( {
		path: `/upgrades/${ purchaseId }/has-extended`,
		apiNamespace: 'wpcom/v2',
	} );
	return response.has_extended;
}

/**
 * Fetches the refund for changing a purchase to another product now, through
 * the cancel endpoint's downgrade. Rejects for a change that can't be made now.
 *
 * GET /wpcom/v2/upgrades/{purchaseId}/downgrade-info
 */
export async function fetchDowngradeInfo(
	purchaseId: number,
	toProductId: number
): Promise< DowngradeInfo > {
	return await wpcom.req.get(
		{
			path: `/upgrades/${ purchaseId }/downgrade-info`,
			apiNamespace: 'wpcom/v2',
		},
		{ to_product_id: toProductId }
	);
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
