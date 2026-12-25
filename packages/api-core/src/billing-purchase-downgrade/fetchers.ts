import { wpcom } from '../wpcom-fetcher';
import type { DowngradeInfo } from './types';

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
