import { useCallback } from 'react';
import type { CheckoutQuantityChange } from './src/hooks/use-checkout-host';
import type { SitelessCheckoutType } from '@automattic/wpcom-checkout';

/**
 * Returns the `onQuantityChange` of a Calypso host. On Akismet checkout, it
 * puts the new quantity in the product slug of the page's URL, like
 * `/checkout/akismet/ak_pro5h_yearly:-q-2`, because that checkout builds its
 * cart from the URL, so reloading the page keeps the quantity.
 */
export function useCalypsoCheckoutQuantityChange(
	sitelessCheckoutType: SitelessCheckoutType | undefined
): ( change: CheckoutQuantityChange ) => void {
	return useCallback(
		( { productSlug, quantity }: CheckoutQuantityChange ) => {
			if ( sitelessCheckoutType !== 'akismet' ) {
				return;
			}
			const quantityPart = quantity ? `:-q-${ quantity }` : '';
			window.history.replaceState(
				null,
				'',
				`/checkout/akismet/${ productSlug }${ quantityPart }${ window.location.search }${ window.location.hash }`
			);
		},
		[ sitelessCheckoutType ]
	);
}
