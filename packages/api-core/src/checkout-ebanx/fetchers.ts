import { wpcom } from '../wpcom-fetcher';
import type { EbanxConfiguration } from './types';

/**
 * @param requestType What the token will be used for, e.g. `new_purchase` or `add_card`.
 */
export async function fetchEbanxConfiguration(
	requestType: string
): Promise< EbanxConfiguration > {
	return await wpcom.req.get( '/me/ebanx-configuration', { request_type: requestType } );
}
