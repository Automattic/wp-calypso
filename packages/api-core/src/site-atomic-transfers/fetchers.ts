import { wpcom } from '../wpcom-fetcher';
import type { AtomicTransfer } from './types';

export async function fetchLatestAtomicTransfer( siteId: number ): Promise< AtomicTransfer > {
	return wpcom.req.get( {
		path: `/sites/${ siteId }/atomic/transfers/latest`,
		apiNamespace: 'wpcom/v2',
	} );
}

/**
 * Every transfer the site has had, newest first. Unlike the latest, these
 * carry no `reverted_at` or `reverted_for_expired_plan`.
 */
export async function fetchAtomicTransfers( siteId: number ): Promise< AtomicTransfer[] > {
	return wpcom.req.get( {
		path: `/sites/${ siteId }/atomic/transfers`,
		apiNamespace: 'wpcom/v2',
	} );
}
