import { useShoppingCart } from '@automattic/shopping-cart';
import { useEffect } from 'react';
import { useCheckoutCartKey } from 'calypso/my-sites/checkout/src/hooks/use-checkout-host';
import {
	contactStepCompletingStore,
	useContactDetails,
} from 'calypso/my-sites/checkout/src/lib/checkout-stores';
import { useValueStore } from 'calypso/my-sites/checkout/src/lib/value-store';

const WAIT_MS = 300;

/**
 * On one page (Variant 1) the payment methods show before the contact details
 * are sent to the cart, and the cart picks the methods (Ebanx cards, Bancontact,
 * iDEAL) from its country. So the country goes to the cart as soon as it's
 * picked. The rest of the location, which sets the tax, still goes when Pay
 * checks the details, as it does today.
 */
export function useCartCountryFromForm( isEnabled: boolean ) {
	const cartKey = useCheckoutCartKey();
	const { responseCart, updateLocation } = useShoppingCart( cartKey );
	const formCountry = useContactDetails().countryCode?.value ?? '';
	const cartCountry = responseCart.tax?.location?.country_code ?? '';
	const isCompleting = useValueStore( contactStepCompletingStore );

	useEffect( () => {
		if ( ! isEnabled || isCompleting || ! formCountry || formCountry === cartCountry ) {
			return;
		}
		const timer = window.setTimeout(
			() => updateLocation( { countryCode: formCountry } ).catch( () => undefined ),
			WAIT_MS
		);
		return () => window.clearTimeout( timer );
	}, [ isEnabled, isCompleting, formCountry, cartCountry, updateLocation ] );
}
