import { wpcom } from '../wpcom-fetcher';
import type {
	WPCOMTransactionEndpointRequestPayload,
	WPCOMTransactionEndpointResponse,
} from './types';

export async function createTransaction(
	body: WPCOMTransactionEndpointRequestPayload
): Promise< WPCOMTransactionEndpointResponse > {
	// The path must stay exactly `/me/transactions`: Calypso's fetcher adds the
	// `X-Fingerprint` header by matching on it (see `client/lib/wp/handlers/fingerprint.js`).
	return await wpcom.req.post( { path: '/me/transactions', body } );
}
