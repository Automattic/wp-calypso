import { fetchWpcomGift } from '@automattic/api-core';
import { queryOptions } from '@tanstack/react-query';

export const wpcomGiftQuery = ( blogId: number ) =>
	queryOptions( {
		queryKey: [ 'gifts', blogId ],
		queryFn: () => fetchWpcomGift( blogId ),
		enabled: blogId > 0,
		retry: false,
		meta: { persist: false },
	} );
