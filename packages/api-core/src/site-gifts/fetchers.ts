import { wpcom } from '../wpcom-fetcher';
import type { WpcomGift, WpcomGiftClaim } from './types';

export async function fetchWpcomGift( blogId: number ): Promise< WpcomGift > {
	return wpcom.req.get( {
		path: `/gifts/${ blogId }`,
		apiNamespace: 'wpcom/v2',
	} );
}

export async function fetchWpcomGiftClaim(
	blogId: number,
	key: string
): Promise< WpcomGiftClaim > {
	return wpcom.req.get(
		{
			path: `/gifts/${ blogId }/claim`,
			apiNamespace: 'wpcom/v2',
		},
		{ key }
	);
}
