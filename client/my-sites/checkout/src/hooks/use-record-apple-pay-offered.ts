import { useAvailablePaymentMethodIds } from '@automattic/composite-checkout';
import { useEffect, useRef } from 'react';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { getApplePayFlow } from '../lib/apple-pay-flow';

/**
 * Records, once per checkout, that Apple Pay was offered and in which flow,
 * to compare with how often it's selected, submitted and purchased.
 */
export default function useRecordApplePayOffered(): void {
	const isOffered = useAvailablePaymentMethodIds().includes( 'apple-pay' );
	const hasRecorded = useRef( false );

	useEffect( () => {
		if ( isOffered && ! hasRecorded.current ) {
			hasRecorded.current = true;
			recordTracksEvent( 'calypso_checkout_apple_pay_offered', {
				apple_pay_flow: getApplePayFlow(),
			} );
		}
	}, [ isOffered ] );
}
