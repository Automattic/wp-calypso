import { wpcom } from '../wpcom-fetcher';
import type { PurchaseCancelOptions, PurchaseDowngradeOptions } from './types';

export async function removePurchase( purchaseId: number ): Promise< void > {
	return wpcom.req.post( {
		path: `/upgrades/${ purchaseId }/delete`,
		apiNamespace: 'wpcom/v2',
	} );
}

export async function cancelAndRefundPurchase(
	purchaseId: number,
	options: PurchaseCancelOptions | PurchaseDowngradeOptions
): Promise< { status: string; message: string } > {
	return wpcom.req.post( {
		path: `/upgrades/${ purchaseId }/cancel`,
		body: options,
		apiNamespace: 'wpcom/v2',
	} );
}

export async function extendPurchaseWithFreeMonth(
	purchaseId: number
): Promise< { status: string; message: string } > {
	return wpcom.req.post( {
		path: `/upgrades/${ purchaseId }/extend`,
		apiNamespace: 'wpcom/v2',
	} );
}
