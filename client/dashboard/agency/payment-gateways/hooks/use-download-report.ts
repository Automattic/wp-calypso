import { useCallback } from 'react';
import { useDownloadCommissionsReport } from '../../woopayments/hooks/use-download-commissions-report';
import type { GatewaySite } from '../types';

/** Only WooPayments has a report endpoint so far. */
export const hasReport = ( site: GatewaySite ) =>
	site.gateway === 'woopayments' && site.state === 'active';

export function useDownloadReport( agencyId: number ) {
	const { downloadCommissionsReport } = useDownloadCommissionsReport( agencyId );
	return useCallback(
		( site: GatewaySite ) => downloadCommissionsReport( site.blogId ),
		[ downloadCommissionsReport ]
	);
}
