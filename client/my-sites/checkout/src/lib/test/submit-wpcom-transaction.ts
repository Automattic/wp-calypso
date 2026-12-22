/**
 * @vitest-environment jsdom
 */
import { claimPreviewSite, createTransaction } from '@automattic/api-core';
import { vi } from 'vitest';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { createWpcomAccountBeforeTransaction } from '../create-wpcom-account-before-transaction';
import submitWpcomTransaction from '../submit-wpcom-transaction';
import type { PaymentProcessorOptions } from '../../types/payment-processors';
import type { WPCOMTransactionEndpointRequestPayload } from '@automattic/wpcom-checkout';

vi.mock( '@automattic/api-core', () => ( {
	claimPreviewSite: vi.fn(),
	createTransaction: vi.fn(),
} ) );
vi.mock( 'calypso/lib/analytics/tracks', () => ( { recordTracksEvent: vi.fn() } ) );
vi.mock( '../create-wpcom-account-before-transaction', () => ( {
	createWpcomAccountBeforeTransaction: vi.fn(),
} ) );

const payload = {
	cart: { products: [] },
	payment: { payment_method: 'stripe' },
} as unknown as WPCOMTransactionEndpointRequestPayload;
const options = { createUserAndSiteBeforeTransaction: false } as PaymentProcessorOptions;
const response = { order_id: 123, paypal_order_id: 'test' };
const responseEvent = 'calypso_checkout_transaction_response';
const leftWaitingEvent = 'calypso_checkout_transaction_left_waiting';

function hidePage() {
	vi.spyOn( document, 'visibilityState', 'get' ).mockReturnValue( 'hidden' );
	document.dispatchEvent( new Event( 'visibilitychange' ) );
}

describe( 'submitWpcomTransaction', () => {
	beforeEach( () => {
		vi.resetAllMocks();
	} );

	afterEach( () => {
		vi.restoreAllMocks();
	} );

	it( 'records the rounded request duration and processing status on success', async () => {
		const result = { ...response, processing_status: 'success' };
		vi.mocked( createTransaction ).mockResolvedValue( result );
		vi.spyOn( performance, 'now' ).mockReturnValueOnce( 10 ).mockReturnValueOnce( 53.7 );

		await expect( submitWpcomTransaction( payload, options ) ).resolves.toBe( result );
		expect( recordTracksEvent ).toHaveBeenCalledExactlyOnceWith( responseEvent, {
			duration_ms: 44,
			outcome: 'success',
			processing_status: 'success',
			payment_method: 'stripe',
		} );
	} );

	it.each( [ { error: 'test_error', code: 400 }, { code: 'test_error' } ] )(
		'records only the error code and rethrows the original rejection (%j)',
		async ( errorFields ) => {
			const error = { ...errorFields, message: 'Not for analytics' };
			vi.mocked( createTransaction ).mockRejectedValue( error );

			await expect( submitWpcomTransaction( payload, options ) ).rejects.toBe( error );
			expect( recordTracksEvent ).toHaveBeenCalledExactlyOnceWith( responseEvent, {
				duration_ms: expect.any( Number ),
				outcome: 'error',
				error_code: 'test_error',
				payment_method: 'stripe',
			} );
		}
	);

	it.each( [ 'visibility', 'pagehide' ] )( 'records left waiting once on %s', async ( trigger ) => {
		const pending = Promise.withResolvers< typeof response >();
		vi.mocked( createTransaction ).mockReturnValue( pending.promise );
		vi.spyOn( performance, 'now' ).mockReturnValueOnce( 100 ).mockReturnValueOnce( 125.4 );
		const submission = submitWpcomTransaction( payload, options );

		vi.spyOn( document, 'visibilityState', 'get' ).mockReturnValue( 'visible' );
		document.dispatchEvent( new Event( 'visibilitychange' ) );
		expect( recordTracksEvent ).not.toHaveBeenCalled();
		if ( trigger === 'pagehide' ) {
			window.dispatchEvent( new Event( 'pagehide' ) );
		}
		hidePage();
		window.dispatchEvent( new Event( 'pagehide' ) );
		expect( recordTracksEvent ).toHaveBeenCalledExactlyOnceWith( leftWaitingEvent, {
			elapsed_ms: 25,
			payment_method: 'stripe',
			trigger,
			use_beacon: true,
		} );

		pending.resolve( response );
		await submission;
	} );

	it.each( [ 'success', 'error' ] )( 'does not record left waiting after %s', async ( outcome ) => {
		if ( outcome === 'error' ) {
			vi.mocked( createTransaction ).mockRejectedValue( new Error( 'Not for analytics' ) );
		} else {
			vi.mocked( createTransaction ).mockResolvedValue( response );
		}
		await Promise.allSettled( [ submitWpcomTransaction( payload, options ) ] );

		hidePage();
		window.dispatchEvent( new Event( 'pagehide' ) );
		expect( recordTracksEvent ).toHaveBeenCalledExactlyOnceWith( responseEvent, {
			duration_ms: expect.any( Number ),
			outcome,
			payment_method: 'stripe',
		} );
	} );

	it( 'excludes account creation from the transaction wait', async () => {
		const account = Promise.withResolvers< typeof payload.cart >();
		vi.mocked( createWpcomAccountBeforeTransaction ).mockReturnValue( account.promise );
		vi.mocked( createTransaction ).mockResolvedValue( response );
		const clock = vi.spyOn( performance, 'now' );
		const submission = submitWpcomTransaction(
			{ ...payload },
			{
				...options,
				createUserAndSiteBeforeTransaction: true,
			}
		);

		hidePage();
		expect( clock ).not.toHaveBeenCalled();
		expect( recordTracksEvent ).not.toHaveBeenCalled();
		account.resolve( payload.cart );
		await submission;
		expect( recordTracksEvent ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'preserves the response and rejection when analytics throws', async () => {
		const error = new Error( 'Transaction failed' );
		vi.mocked( createTransaction ).mockResolvedValueOnce( response ).mockRejectedValueOnce( error );
		vi.mocked( recordTracksEvent ).mockImplementation( () => {
			throw new Error( 'Analytics failed' );
		} );

		await expect( submitWpcomTransaction( payload, options ) ).resolves.toBe( response );
		await expect( submitWpcomTransaction( payload, options ) ).rejects.toBe( error );
	} );

	it( 'records nothing when claiming the preview site fails before the request', async () => {
		const error = new Error( 'claim failed' );
		vi.mocked( claimPreviewSite ).mockRejectedValue( error );

		await expect(
			submitWpcomTransaction( payload, { ...options, claimPreviewId: 123 } )
		).rejects.toBe( error );
		expect( createTransaction ).not.toHaveBeenCalled();
		expect( recordTracksEvent ).not.toHaveBeenCalled();
	} );
} );
