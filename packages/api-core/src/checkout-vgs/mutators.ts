import { wpcom } from '../wpcom-fetcher';
import type { EbanxVgsTokenizeRequest, EbanxVgsTokenizeResponse } from './types';

/**
 * Exchanges VGS card aliases for an EBANX payment token, server-side.
 */
export async function tokenizeEbanxCardWithVgs(
	body: EbanxVgsTokenizeRequest
): Promise< EbanxVgsTokenizeResponse > {
	return await wpcom.req.post( {
		path: '/transact/vgs/wpcom/ebanx/tokenize',
		apiNamespace: 'wpcom/v2',
		body,
	} );
}
