import { useLocalizeUrl } from '@automattic/i18n-utils';
import { useCallback, useLayoutEffect } from 'react';
import { claimPreviewUrlStore, signupCheckoutStore } from '../../lib/checkout-stores';

/** Where single-page signup starts, and where leaving it goes back to. */
export const SIGNUP_PRICING_URL = 'https://wordpress.com/pricing/';

/**
 * Tells the host while checkout shows single-page signup (see
 * `signupCheckoutStore`), and the preview site it's keeping, if any. Off again
 * when checkout goes.
 */
export function useMarkSignupCheckout( isSignup: boolean, claimPreviewUrl?: string ) {
	useLayoutEffect( () => {
		signupCheckoutStore.set( isSignup );
		claimPreviewUrlStore.set( claimPreviewUrl );
		return () => {
			signupCheckoutStore.set( false );
			claimPreviewUrlStore.set( undefined );
		};
	}, [ isSignup, claimPreviewUrl ] );
}

/**
 * For the host: where leaving checkout goes while it shows single-page signup,
 * the preview it's keeping or the pricing page in the visitor's language, or undefined anywhere else.
 * Called when leaving, so it reads the store as it is then.
 */
export function useSignupLeaveUrl(): () => string | undefined {
	const localizeUrl = useLocalizeUrl();
	return useCallback(
		() =>
			signupCheckoutStore.get()
				? ( claimPreviewUrlStore.get() ?? localizeUrl( SIGNUP_PRICING_URL ) )
				: undefined,
		[ localizeUrl ]
	);
}
