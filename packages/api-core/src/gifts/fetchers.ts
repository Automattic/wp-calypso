import { wpcom } from '../wpcom-fetcher';
import type { WpcomGift } from './types';

export async function fetchWpcomGift( blogId: number ): Promise< WpcomGift > {
	return wpcom.req.get( {
		path: `/gifts/${ blogId }`,
		apiNamespace: 'wpcom/v2',
	} );
}
