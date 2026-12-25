import {
	claimWpcomGift,
	fetchWpcomGift,
	fetchWpcomGiftClaim,
	isWpError,
} from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';

const retryTransientGiftError = ( failureCount: number, error: Error ) =>
	! ( isWpError( error ) && error.status >= 400 && error.status < 500 ) && failureCount < 3;

export const wpcomGiftQuery = ( blogId: number ) =>
	queryOptions( {
		queryKey: [ 'gifts', blogId ],
		queryFn: () => fetchWpcomGift( blogId ),
		enabled: blogId > 0,
		retry: retryTransientGiftError,
		meta: { persist: false },
	} );

export const wpcomGiftClaimQuery = ( blogId: number, key: string ) =>
	queryOptions( {
		queryKey: [ 'gifts', blogId, 'claim', key ],
		queryFn: () => fetchWpcomGiftClaim( blogId, key ),
		enabled: blogId > 0 && !! key,
		retry: retryTransientGiftError,
		meta: { persist: false },
	} );

export const claimWpcomGiftMutation = ( blogId: number, key: string ) =>
	mutationOptions( {
		meta: { statId: 'gift-claim' },
		mutationFn: ( targetBlogId: number ) => claimWpcomGift( blogId, key, targetBlogId ),
	} );
