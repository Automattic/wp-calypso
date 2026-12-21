import { claimPreviewSite, createTransaction } from '@automattic/api-core';
import { translate } from 'i18n-calypso';
import { createWpcomAccountBeforeTransaction } from './create-wpcom-account-before-transaction';
import type { PaymentProcessorOptions } from '../types/payment-processors';
import type {
	WPCOMTransactionEndpointRequestPayload,
	WPCOMTransactionEndpointResponse,
} from '@automattic/wpcom-checkout';

async function claimPreviewBeforeTransaction( claimPreviewId: number ): Promise< void > {
	try {
		await claimPreviewSite( claimPreviewId );
	} catch ( error ) {
		switch ( ( error as { code?: string } ).code ) {
			case 'preview_site_not_ready':
			case 'preview_site_busy':
				throw new Error(
					translate( 'Your preview site is still being set up. Try again in a minute.' ),
					{ cause: error }
				);
			case 'preview_site_not_found':
				throw new Error(
					translate(
						'We couldn’t find your preview site. If you already kept it, it’s in your account. If not, open the link you were given again in this browser, then try again.'
					),
					{ cause: error }
				);
			default:
				throw error;
		}
	}
}

/**
 * Submit a transaction to the WPCOM transactions endpoint.
 *
 * Please do not alter payload inside this function if possible to retain type
 * safety. Instead, alter `createTransactionEndpointRequestPayload` or add a
 * new type safe function that works similarly (see
 * `createWpcomAccountBeforeTransaction`).
 */
export default async function submitWpcomTransaction(
	payload: WPCOMTransactionEndpointRequestPayload,
	transactionOptions: PaymentProcessorOptions
): Promise< WPCOMTransactionEndpointResponse > {
	if ( transactionOptions.createUserAndSiteBeforeTransaction ) {
		payload.cart = await createWpcomAccountBeforeTransaction( payload.cart, transactionOptions );
	}

	// Claiming needs the account. If it fails, nothing is charged.
	if ( transactionOptions.claimPreviewId ) {
		await claimPreviewBeforeTransaction( transactionOptions.claimPreviewId );
	}

	return createTransaction( payload );
}
