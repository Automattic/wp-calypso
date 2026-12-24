import { claimPreviewSite, createTransaction } from '@automattic/api-core';
import { translate } from 'i18n-calypso';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { createWpcomAccountBeforeTransaction } from './create-wpcom-account-before-transaction';
import type { PaymentProcessorOptions } from '../types/payment-processors';
import type {
	WPCOMTransactionEndpointRequestPayload,
	WPCOMTransactionEndpointResponse,
} from '@automattic/wpcom-checkout';

function getErrorCode( reason: unknown ): string | undefined {
	if ( ! reason || typeof reason !== 'object' ) {
		return;
	}
	const { error, code } = reason as { error?: unknown; code?: unknown };
	if ( typeof error === 'string' ) {
		return error;
	}
	return typeof code === 'string' ? code : undefined;
}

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
 * Submit a transaction to the WPCOM transactions endpoint and measure the request wait.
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

	// Optional so that measuring can never stop a purchase.
	const payment_method = payload.payment?.payment_method;
	let response: WPCOMTransactionEndpointResponse | undefined;
	let rejection: unknown;
	let outcome: 'success' | 'error' = 'error';
	const startedAt = performance.now();
	const elapsedMs = () => Math.round( performance.now() - startedAt );
	let recordedLeftWaiting = false;
	const recordLeftWaiting = ( trigger: 'visibility' | 'pagehide' ) => {
		if ( recordedLeftWaiting ) {
			return;
		}
		recordedLeftWaiting = true;
		try {
			recordTracksEvent( 'calypso_checkout_transaction_left_waiting', {
				elapsed_ms: elapsedMs(),
				payment_method,
				trigger,
				use_beacon: true,
			} );
		} catch {
			// Analytics must not interfere with checkout.
		}
	};
	const onVisibilityChange = () => {
		if ( document.visibilityState === 'hidden' ) {
			recordLeftWaiting( 'visibility' );
		}
	};
	const onPageHide = () => recordLeftWaiting( 'pagehide' );
	const isBrowser = typeof document !== 'undefined' && typeof window !== 'undefined';
	try {
		const request = createTransaction( payload );
		if ( isBrowser ) {
			document.addEventListener( 'visibilitychange', onVisibilityChange );
			window.addEventListener( 'pagehide', onPageHide );
		}
		response = await request;
		outcome = 'success';
		return response;
	} catch ( error ) {
		rejection = error;
		throw error;
	} finally {
		if ( isBrowser ) {
			document.removeEventListener( 'visibilitychange', onVisibilityChange );
			window.removeEventListener( 'pagehide', onPageHide );
		}

		try {
			const duration_ms = elapsedMs();
			const error_code = getErrorCode( rejection );
			const processing_status =
				response &&
				'processing_status' in response &&
				typeof response.processing_status === 'string'
					? response.processing_status
					: undefined;
			recordTracksEvent( 'calypso_checkout_transaction_response', {
				duration_ms,
				outcome,
				payment_method,
				...( processing_status !== undefined && { processing_status } ),
				...( error_code !== undefined && { error_code } ),
			} );
		} catch {
			// Analytics must not change the transaction result.
		}
	}
}
