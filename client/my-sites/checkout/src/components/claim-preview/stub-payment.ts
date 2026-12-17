import { makeSuccessResponse } from '@automattic/composite-checkout';
import type { PaymentProcessorFunction } from '@automattic/composite-checkout';

type Processors = Record< string, PaymentProcessorFunction >;

const PAYMENT_MS = 1800;

/**
 * For a sample preview: replaces every payment processor, so pressing Pay
 * creates no account, claims no site and charges nothing.
 */
export function stubPaymentProcessors( processors: Processors ): Processors {
	const pay = async () => {
		await new Promise( ( resolve ) => setTimeout( resolve, PAYMENT_MS ) );
		return makeSuccessResponse( {} );
	};
	return Object.fromEntries( Object.keys( processors ).map( ( id ) => [ id, pay ] ) );
}
