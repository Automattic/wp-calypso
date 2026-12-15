import { browserLocation } from '@automattic/calypso-url';
import { useLocalizeUrl } from '@automattic/i18n-utils';
import { useCallback } from 'react';
import type { CheckoutLeaveRequest } from '../../hooks/use-checkout-host';

/** Where single-page signup starts, and where emptying its cart goes back to. */
export const SIGNUP_PRICING_URL = 'https://wordpress.com/pricing/';

/**
 * Single-page signup's way out when the cart is emptied: back to the pricing
 * page, in the visitor's language. Checkout's own way would pick `cancel_to`,
 * the previous page or an onboarding flow, and someone who came straight from
 * the pricing page has only the last of those. Anything else leaves as usual.
 */
export function useSignupLeave(
	onLeave: ( request: CheckoutLeaveRequest ) => void,
	isSignup: boolean
) {
	const localizeUrl = useLocalizeUrl();
	return useCallback(
		( request: CheckoutLeaveRequest ) => {
			if ( isSignup && request.hasClearedCart ) {
				browserLocation.assign( localizeUrl( SIGNUP_PRICING_URL ) );
				return;
			}
			onLeave( request );
		},
		[ isSignup, localizeUrl, onLeave ]
	);
}
