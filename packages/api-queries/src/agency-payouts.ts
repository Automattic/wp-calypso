import { fetchTipaltiIFrameUrl, fetchTipaltiPayee } from '@automattic/api-core';
import { queryOptions } from '@tanstack/react-query';

export const tipaltiIFrameUrlQuery = ( agencyId: number ) =>
	queryOptions( {
		queryKey: [ 'agency', agencyId, 'tipalti-iframe-url' ] as const,
		queryFn: () => fetchTipaltiIFrameUrl( agencyId ),
		enabled: !! agencyId,
	} );

export const tipaltiPayeeQuery = ( agencyId: number ) =>
	queryOptions( {
		queryKey: [ 'agency', agencyId, 'tipalti-payee' ] as const,
		queryFn: () => fetchTipaltiPayee( agencyId ),
		enabled: !! agencyId,
	} );
