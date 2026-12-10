import { useShoppingCart } from '@automattic/shopping-cart';
import { useEffect, useRef } from 'react';
import { useCheckoutCartKey } from 'calypso/my-sites/checkout/src/hooks/use-checkout-host';
import {
	contactStepCompletingStore,
	useContactDetails,
} from 'calypso/my-sites/checkout/src/lib/checkout-stores';
import { useValueStore } from 'calypso/my-sites/checkout/src/lib/value-store';
import {
	getCartLocationKey,
	recordCartTaxSource,
	useFormTaxLocation,
} from './use-form-tax-location';
import type { TaxLocationUpdate } from '@automattic/shopping-cart';
import type { ManagedContactDetails } from '@automattic/wpcom-checkout';

const COUNTRY_WAIT_MS = 300;
const ADDRESS_WAIT_MS = 1000;

/**
 * Whether the shopper has changed a contact field. The country found from
 * their IP and their saved details are put in the form without this, and
 * reach the cart through the contact step as they always have.
 */
export function hasShopperEditedContactDetails( contactDetails: ManagedContactDetails ): boolean {
	return Object.values( contactDetails ).some(
		( field ) => !! field && typeof field === 'object' && 'isTouched' in field && !! field.isTouched
	);
}

/**
 * On one page (Variant 1) there's no Continue to send the contact details to
 * the cart, but the cart picks the payment methods from its country and works
 * out the tax from the address. So a newly picked country goes to the cart
 * straight away, and the whole address once it's complete and the shopper has
 * stopped typing, so the total includes tax before Pay. Tax is worked out by
 * an outside service, so nothing is sent until the shopper edits the form, and
 * an incomplete address, or one the cart already has, is never sent. The VAT
 * ID still goes, checked, when Pay is pressed.
 */
export function useCartLocationFromForm( isEnabled: boolean ) {
	const cartKey = useCheckoutCartKey();
	const { responseCart, updateLocation } = useShoppingCart( cartKey );
	const isCompleting = useValueStore( contactStepCompletingStore );
	const hasEdits = hasShopperEditedContactDetails( useContactDetails() );
	const { location, isComplete, isCurrent } = useFormTaxLocation();
	const formCountry = location?.countryCode ?? '';
	const isNewCountry = formCountry !== ( responseCart.tax?.location?.country_code ?? '' );
	const cartLocationKey = getCartLocationKey( responseCart );

	let update: TaxLocationUpdate | undefined;
	if ( isComplete && ! isCurrent ) {
		update = location;
	} else if ( formCountry && isNewCountry ) {
		update = { countryCode: formCountry };
	}
	const updateKey = update ? JSON.stringify( update ) : '';
	const isFullUpdate = isComplete && ! isCurrent;
	const wait = isNewCountry ? COUNTRY_WAIT_MS : ADDRESS_WAIT_MS;

	// What was last sent, and the cart location it came back as. It isn't sent
	// again while it's on its way, or while the cart still holds what it
	// returned (the server may tidy a postal code's spacing, say). Once anything
	// else changes the cart, or the update fails, it can go again.
	const lastSent = useRef( { updateKey: '', cartLocationKey: '' } );

	useEffect( () => {
		const sent = lastSent.current;
		const isAlreadySent =
			sent.updateKey === updateKey &&
			( ! sent.cartLocationKey || sent.cartLocationKey === cartLocationKey );
		if ( ! isEnabled || ! hasEdits || isCompleting || ! updateKey || isAlreadySent ) {
			return;
		}
		const timer = window.setTimeout( () => {
			const sending = { updateKey, cartLocationKey: '' };
			lastSent.current = sending;
			const sentLocation: TaxLocationUpdate = JSON.parse( updateKey );
			updateLocation( sentLocation )
				.then( ( updatedCart ) => {
					sending.cartLocationKey = getCartLocationKey( updatedCart );
					if ( isFullUpdate ) {
						recordCartTaxSource( sentLocation, updatedCart );
					}
				} )
				.catch( () => {
					if ( lastSent.current === sending ) {
						lastSent.current = { updateKey: '', cartLocationKey: '' };
					}
				} );
		}, wait );
		return () => window.clearTimeout( timer );
	}, [
		isEnabled,
		hasEdits,
		isCompleting,
		updateKey,
		isFullUpdate,
		cartLocationKey,
		wait,
		updateLocation,
	] );
}
