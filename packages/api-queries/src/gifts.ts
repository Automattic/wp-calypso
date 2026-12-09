import {
	claimWpcomGift,
	fetchWpcomGift,
	fetchWpcomGiftClaim,
	isWpError,
} from '@automattic/api-core';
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
		retry: ( failureCount, error ) =>
			! ( isWpError( error ) && error.status >= 400 && error.status < 500 ) && failureCount < 3,
		meta: { persist: false },
	} );

export const claimWpcomGiftMutation = ( blogId: number, key: string ) =>
	mutationOptions( {
		meta: { statId: 'gift-claim' },
		mutationFn: ( targetBlogId: number ) => claimWpcomGift( blogId, key, targetBlogId ),
	} );
