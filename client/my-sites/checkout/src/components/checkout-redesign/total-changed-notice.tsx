import { useShoppingCart } from '@automattic/shopping-cart';
import { Notice } from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import { useEffect } from 'react';
import { useCheckoutCartKey } from 'calypso/my-sites/checkout/src/hooks/use-checkout-host';
import { createValueStore, useValueStore } from 'calypso/my-sites/checkout/src/lib/value-store';
import { formatTotal } from './cart-cards/prices';

/**
 * Whether the last Pay stopped because checking the details changed the
 * total (the tax for the address, or a VAT ID), so the shopper sees the new
 * total before paying it.
 */
export const totalChangedStore = createValueStore< boolean >( false );

/**
 * The cart's total before and after Pay sent the details in the form.
 */
export interface ContactTotalChange {
	before: number;
	after: number;
}

/**
 * Whether sending the details at Pay changed the total the shopper saw when
 * pressing it. A change from an earlier Pay (or from loading the page) was
 * already shown, so it doesn't count.
 */
export function didPayChangeTotal(
	change: ContactTotalChange | null,
	totalShown: number
): boolean {
	return !! change && change.before === totalShown && change.after !== totalShown;
}

/**
 * Pay checks the details before paying, and on one page that's when a new
 * VAT ID, or an address the cart hadn't caught up with, reaches the cart. If
 * that changes the total, Pay stops and says so above itself, and the shopper
 * pays the new total with the next press.
 */
export function TotalChangedNotice() {
	const translate = useTranslate();
	const cartKey = useCheckoutCartKey();
	const { responseCart } = useShoppingCart( cartKey );
	const hasTotalChanged = useValueStore( totalChangedStore );
	useEffect( () => () => totalChangedStore.set( false ), [] );
	if ( ! hasTotalChanged ) {
		return null;
	}
	return (
		<Notice status="warning" isDismissible={ false }>
			{ translate(
				'Nothing was charged. Your total is now %(total)s, with tax for your details. Check it, then pay again.',
				{
					args: { total: formatTotal( responseCart.total_cost_integer, responseCart.currency ) },
				}
			) }
		</Notice>
	);
}
