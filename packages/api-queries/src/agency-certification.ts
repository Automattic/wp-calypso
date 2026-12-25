import { fetchAgencyApwdDiscountCode } from '@automattic/api-core';
import { queryOptions } from '@tanstack/react-query';

/**
 * The agency's Advanced Professional WordPress Developer discount code, or null
 * when it has no active coupon.
 */
export const agencyApwdDiscountCodeQuery = ( agencyId: number ) =>
	queryOptions( {
		queryKey: [ 'agency', agencyId, 'apwd-discount-code' ] as const,
		queryFn: () => fetchAgencyApwdDiscountCode( agencyId ),
		// Matches the server's HubSpot cache.
		staleTime: 15 * 60 * 1000,
		retry: false,
		// The code works as a coupon, so it stays out of localStorage.
		meta: { persist: false },
	} );
