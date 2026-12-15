import { useLocalizeUrl } from '@automattic/i18n-utils';
import { useCallback, useLayoutEffect } from 'react';
import { signupCheckoutStore } from '../../lib/checkout-stores';
import {
	SINGLE_PAGE_SIGNUP_VARIANT,
	setCheckoutVariantForTracks,
} from '../../lib/checkout-variant-tracks';

/** Where single-page signup starts, and where leaving it goes back to. */
export const SIGNUP_PRICING_URL = 'https://wordpress.com/pricing/';

/**
 * Tells the host while checkout shows single-page signup (see
 * `signupCheckoutStore`), and Tracks, whose events then carry
 * `checkout_variant: single_page_signup`. Off again when checkout goes.
 */
export function useMarkSignupCheckout( isSignup: boolean ) {
	useLayoutEffect( () => {
		signupCheckoutStore.set( isSignup );
		setCheckoutVariantForTracks( isSignup ? SINGLE_PAGE_SIGNUP_VARIANT : undefined );
		return () => {
			signupCheckoutStore.set( false );
			setCheckoutVariantForTracks( undefined );
		};
	}, [ isSignup ] );
}

/**
 * For the host: where leaving checkout goes while it shows single-page signup,
 * the pricing page in the visitor's language, or undefined anywhere else.
 * Called when leaving, so it reads the store as it is then.
 */
export function useSignupLeaveUrl(): () => string | undefined {
	const localizeUrl = useLocalizeUrl();
	return useCallback(
		() => ( signupCheckoutStore.get() ? localizeUrl( SIGNUP_PRICING_URL ) : undefined ),
		[ localizeUrl ]
	);
}
