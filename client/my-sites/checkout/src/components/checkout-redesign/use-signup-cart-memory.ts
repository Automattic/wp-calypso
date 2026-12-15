import { createRequestCartProduct } from '@automattic/shopping-cart';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { RequestCartProduct, ResponseCart } from '@automattic/shopping-cart';

const STORAGE_KEY = 'checkout-redesign-signup-cart';

interface SavedCart {
	/** The product in the checkout address the cart was opened with. */
	productAlias: string;
	products: RequestCartProduct[];
	coupon: string;
}

function readSavedCart( productAlias: string ): SavedCart | undefined {
	try {
		const saved = JSON.parse( window.sessionStorage.getItem( STORAGE_KEY ) ?? 'null' );
		if (
			saved?.productAlias !== productAlias ||
			! Array.isArray( saved.products ) ||
			! saved.products.length
		) {
			return undefined;
		}
		// This throws for a product without a slug, so a damaged cart is ignored whole.
		return {
			productAlias,
			products: saved.products.map( createRequestCartProduct ),
			coupon: typeof saved.coupon === 'string' ? saved.coupon : '',
		};
	} catch {
		return undefined;
	}
}

function forgetSavedCart() {
	try {
		window.sessionStorage.removeItem( STORAGE_KEY );
	} catch {}
}

function saveCart( productAlias: string, responseCart: ResponseCart ) {
	const products = responseCart.products
		// A mailbox's product holds the buyer's email addresses, which aren't ours to store.
		.filter( ( { extra } ) => ! extra?.email_users && ! extra?.google_apps_users )
		.map( createRequestCartProduct );
	if ( ! products.length ) {
		forgetSavedCart();
		return;
	}
	const saved: SavedCart = {
		productAlias,
		products,
		coupon: responseCart.is_coupon_applied ? responseCart.coupon : '',
	};
	try {
		window.sessionStorage.setItem( STORAGE_KEY, JSON.stringify( saved ) );
	} catch {}
}

/**
 * Keeps a signed-out signup's cart through a refresh. The server can't return
 * a logged-out cart, so without this a refresh starts over from the product in
 * the address: the term goes back to the default and the domain is lost.
 *
 * It remembers the products and the coupon, never contact or payment details,
 * for this tab only, and only for the same product in the address. Emptying the
 * cart or buying it forgets it.
 */
export function useSignupCartMemory( {
	isEnabled,
	productAlias,
}: {
	/** Whether this is a signed-out signup. Anything else reads and saves nothing. */
	isEnabled: boolean;
	productAlias: string | null | undefined;
} ) {
	const alias = isEnabled ? productAlias : undefined;
	const [ savedCart ] = useState( () => ( alias ? readSavedCart( alias ) : undefined ) );
	const isForgotten = useRef( false );

	const rememberCart = useCallback(
		( responseCart: ResponseCart ) => {
			if ( alias && ! isForgotten.current ) {
				saveCart( alias, responseCart );
			}
		},
		[ alias ]
	);
	const forgetCart = useCallback( () => {
		if ( alias ) {
			isForgotten.current = true;
			forgetSavedCart();
		}
	}, [ alias ] );

	return { savedCart, rememberCart, forgetCart };
}

/** Saves the cart whenever the server confirms a change to it. */
export function useRememberCart( {
	rememberCart,
	responseCart,
	isSettled,
}: {
	rememberCart: ( responseCart: ResponseCart ) => void;
	responseCart: ResponseCart;
	/** Whether the cart has loaded, has no change on its way, and has no error. */
	isSettled: boolean;
} ) {
	useEffect( () => {
		if ( isSettled ) {
			rememberCart( responseCart );
		}
	}, [ isSettled, rememberCart, responseCart ] );
}
