import { wpcom } from '../wpcom-fetcher';
import type { InitiateAtomicTransferParams, InitiateAtomicTransferResponse } from './types';

export async function initiateAtomicTransfer(
	siteId: number,
	{ context, geo_affinity }: InitiateAtomicTransferParams
): Promise< InitiateAtomicTransferResponse > {
	const response: InitiateAtomicTransferResponse = await wpcom.req.post( {
		path: `/sites/${ siteId }/automated-transfers/initiate`,
		body: { context, ...( geo_affinity && { geo_affinity } ) },
	} );

	// The endpoint can answer without starting anything, which leaves nothing to wait for.
	if ( ! response?.transfer_id ) {
		throw new Error( 'initiate_failure' );
	}

	return response;
}
