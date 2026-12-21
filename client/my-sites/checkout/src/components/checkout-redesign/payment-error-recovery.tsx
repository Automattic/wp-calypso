import {
	TransactionStatus,
	useAvailablePaymentMethodIds,
	usePaymentMethodId,
	useTransactionStatus,
} from '@automattic/composite-checkout';
import { Button } from '@wordpress/components';
import DOMPurify from 'dompurify';
import { useTranslate } from 'i18n-calypso';
import { useEffect, useRef } from 'react';
import { createValueStore, useValueStore } from 'calypso/my-sites/checkout/src/lib/value-store';

interface PaymentError {
	message: string | null;
	paymentMethodId: string | null | undefined;
}

/**
 * The last failed payment, kept until the shopper tries again. Checkout resets
 * its own transaction error as soon as it's reported, so the payment step
 * reads it from here instead.
 */
export const paymentErrorStore = createValueStore< PaymentError | null >( null );

/**
 * A failed payment, said in the payment step with the ways to pay that are
 * left, instead of a notice at the top of the page.
 */
export function PaymentErrorRecovery() {
	const translate = useTranslate();
	const paymentError = useValueStore( paymentErrorStore );
	const availableIds = useAvailablePaymentMethodIds();
	const [ , setPaymentMethodId ] = usePaymentMethodId();
	const { transactionStatus } = useTransactionStatus();
	const alertRef = useRef< HTMLDivElement >( null );

	useEffect( () => {
		if ( transactionStatus === TransactionStatus.PENDING ) {
			paymentErrorStore.set( null );
		}
	}, [ transactionStatus ] );

	// Pay can be far below on a phone, so bring the message into view.
	useEffect( () => {
		if ( paymentError ) {
			alertRef.current?.scrollIntoView?.( { behavior: 'smooth', block: 'center' } );
		}
	}, [ paymentError ] );

	if ( ! paymentError ) {
		return null;
	}

	const switchTo = ( id: string ) => {
		paymentErrorStore.set( null );
		setPaymentMethodId( id );
	};
	const otherWays = [
		{ id: 'apple-pay', label: translate( 'Use Apple Pay' ) },
		{ id: 'google-pay', label: translate( 'Use Google Pay' ) },
		{ id: 'paypal-js', label: translate( 'Use PayPal' ) },
	].filter( ( way ) => way.id !== paymentError.paymentMethodId && availableIds.includes( way.id ) );

	return (
		<div className="checkout-redesign-payment-error" role="alert" ref={ alertRef }>
			<p>
				<strong>{ translate( 'Your payment didn’t go through.' ) }</strong>{ ' ' }
				{ translate( 'Nothing was charged, and your order and details are saved.' ) }
			</p>
			{ paymentError.message && (
				<div
					className="checkout-redesign-payment-error__reason"
					// eslint-disable-next-line react/no-danger -- The API response can contain links, as in today's notice.
					dangerouslySetInnerHTML={ { __html: DOMPurify.sanitize( paymentError.message ) } }
				/>
			) }
			<div className="checkout-redesign-payment-error__actions">
				{ otherWays.map( ( way ) => (
					<Button
						key={ way.id }
						__next40pxDefaultSize
						size="compact"
						variant="secondary"
						onClick={ () => switchTo( way.id ) }
					>
						{ way.label }
					</Button>
				) ) }
				{ availableIds.includes( 'card' ) && (
					<Button
						__next40pxDefaultSize
						size="compact"
						variant="secondary"
						onClick={ () => switchTo( 'card' ) }
					>
						{ translate( 'Use a different card' ) }
					</Button>
				) }
			</div>
		</div>
	);
}
