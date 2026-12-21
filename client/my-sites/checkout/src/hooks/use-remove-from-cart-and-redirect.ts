import { useShoppingCart } from '@automattic/shopping-cart';
import { useCallback, useState, useRef, useEffect } from 'react';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import type { CheckoutLeaveRequest } from './use-checkout-host';
import type { CartKey, ResponseCart } from '@automattic/shopping-cart';

export type RemoveCheckoutItem = (
	item: string | { bundleGroupId: string }
) => Promise< ResponseCart >;

/**
 * Removes a product or bundle from the cart, and leaves checkout through the host's
 * `onLeave` when that empties the cart. `CheckoutMain` calls this above its own
 * `CheckoutHostProvider`, so it takes `onLeave` rather than reading it from
 * `useCheckoutLeave()`.
 */
export default function useRemoveFromCartAndRedirect(
	cartKey: CartKey,
	onLeave: ( request: CheckoutLeaveRequest ) => void
): {
	isRemovingProductFromCart: boolean;
	removeProductFromCartAndMaybeRedirect: RemoveCheckoutItem;
} {
	const { removeProductFromCart, replaceProductsInCart, responseCart } = useShoppingCart( cartKey );

	const redirectDueToEmptyCart = useCallback( () => {
		recordTracksEvent( 'calypso_empty_cart_redirect' );
		onLeave( { hasClearedCart: true } );
	}, [ onLeave ] );

	const isMounted = useRef( true );
	useEffect( () => {
		isMounted.current = true;
		return () => {
			isMounted.current = false;
		};
	}, [] );

	const [ isRemovingProductFromCart, setIsRemovingFromCart ] = useState< boolean >( false );
	const removeProductFromCartAndMaybeRedirect = useCallback< RemoveCheckoutItem >(
		( item ) => {
			setIsRemovingFromCart( true );
			const removal =
				typeof item === 'string'
					? removeProductFromCart( item )
					: replaceProductsInCart(
							responseCart.products.filter(
								( product ) => product.extra?.domain_bundle_group_id !== item.bundleGroupId
							)
						);
			return removal
				.then( ( cart: ResponseCart ) => {
					if ( cart.products.length === 0 ) {
						redirectDueToEmptyCart();
						// Don't turn off isRemovingProductFromCart if we are redirecting so that the loading page remains active.
						return cart;
					}
					if ( isMounted.current ) {
						setIsRemovingFromCart( false );
					}
					return cart;
				} )
				.catch( ( error ) => {
					if ( isMounted.current ) {
						setIsRemovingFromCart( false );
					}
					// Re-throw error so that the consumer of this action can treat it the same as removeProductFromCart
					throw error;
				} );
		},
		[ redirectDueToEmptyCart, removeProductFromCart, replaceProductsInCart, responseCart.products ]
	);

	return {
		isRemovingProductFromCart,
		removeProductFromCartAndMaybeRedirect,
	};
}
