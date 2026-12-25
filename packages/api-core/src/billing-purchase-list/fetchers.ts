import { normalizePurchase } from '../billing-purchase/fetchers';
import { wpcom } from '../wpcom-fetcher';
import type { Purchase } from '../billing-purchase/types';

export async function fetchUserPurchases(): Promise< Purchase[] > {
	const data = await wpcom.req.get( {
		path: '/upgrades',
		apiVersion: '1.2',
	} );
	return data.map( normalizePurchase );
}

export async function fetchUserTransferredPurchases(): Promise< Purchase[] > {
	const data = await wpcom.req.get( {
		path: '/upgrades?type=transferred',
		apiVersion: '1.2',
	} );
	return data.map( normalizePurchase );
}

export async function fetchSitePurchases( siteId: number | string ): Promise< Purchase[] > {
	const data = await wpcom.req.get( {
		path: `/upgrades?site=${ siteId }`,
		apiVersion: '1.2',
	} );
	return data.map( normalizePurchase );
}
