import { wpcom } from '../wpcom-fetcher';
import type { AgencyApwdDiscountCode } from './types';

export async function fetchAgencyApwdDiscountCode(
	agencyId: number
): Promise< AgencyApwdDiscountCode | null > {
	return wpcom.req.get( {
		path: `/agency/${ agencyId }/apwd-discount-code`,
		apiNamespace: 'wpcom/v2',
	} );
}
