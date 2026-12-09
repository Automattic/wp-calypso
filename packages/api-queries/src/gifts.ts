import { claimWpcomGift, fetchWpcomGift, fetchWpcomGiftClaim } from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';

export const wpcomGiftQuery = ( blogId: number ) =>
	queryOptions( {
		queryKey: [ 'gifts', blogId ],
		queryFn: () => fetchWpcomGift( blogId ),
		enabled: blogId > 0,
		retry: false,
		meta: { persist: false },
	} );

export const wpcomGiftClaimQuery = ( blogId: number, key: string ) =>
	queryOptions( {
		queryKey: [ 'gifts', blogId, 'claim', key ],
		queryFn: () => fetchWpcomGiftClaim( blogId, key ),
		enabled: blogId > 0 && !! key,
		retry: false,
		meta: { persist: false },
	} );

export const claimWpcomGiftMutation = ( blogId: number, key: string ) =>
	mutationOptions( {
		meta: { statId: 'gift-claim' },
		mutationFn: ( targetBlogId: number ) => claimWpcomGift( blogId, key, targetBlogId ),
	} );
