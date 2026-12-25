import { normalizePurchase } from '../billing-purchase/fetchers';
import { wpcom } from '../wpcom-fetcher';
import type { Purchase } from '../billing-purchase/types';

export async function setPurchaseAutoRenew(
	purchaseId: number,
	autoRenew: boolean
): Promise< { success: boolean; upgrade: Purchase } > {
	const action = autoRenew ? 'enable-auto-renew' : 'disable-auto-renew';
	const data = await wpcom.req.post( {
		path: `/upgrades/${ purchaseId }/${ action }`,
		apiVersion: '1.1',
	} );
	return {
		success: data.success,
		upgrade: normalizePurchase( data.upgrade ),
	};
}
