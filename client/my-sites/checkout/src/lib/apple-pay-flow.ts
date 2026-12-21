import { isEnabled } from '@automattic/calypso-config';

/**
 * How the buyer pays with Apple Pay: in Apple's own sheet (Safari), or by
 * scanning a code with an iPhone (other browsers, through Stripe's Express
 * Checkout Element). Both use the `apple-pay` payment method, so this tells
 * them apart in Tracks and on the purchase.
 */
export type ApplePayFlow = 'native' | 'qr_code';

// Browsers with Apple's own payment API (Safari) keep the button that uses it.
export function shouldUseApplePayExpress(): boolean {
	return (
		isEnabled( 'checkout/apple-pay-all-browsers' ) &&
		typeof window !== 'undefined' &&
		! ( 'ApplePaySession' in window )
	);
}

export function getApplePayFlow(): ApplePayFlow {
	return shouldUseApplePayExpress() ? 'qr_code' : 'native';
}

/**
 * Tracks properties for an event about a payment method: the Apple Pay flow
 * for Apple Pay, and nothing for anything else.
 */
export function getApplePayFlowProps( paymentMethodId: string ): { apple_pay_flow?: ApplePayFlow } {
	return paymentMethodId === 'apple-pay' ? { apple_pay_flow: getApplePayFlow() } : {};
}
