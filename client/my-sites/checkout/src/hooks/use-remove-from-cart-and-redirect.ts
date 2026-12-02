import { useShoppingCart } from '@automattic/shopping-cart';
import { useCallback, useState, useRef, useEffect } from 'react';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import type { CheckoutLeaveRequest } from './use-checkout-host';
import type { CartKey, RemoveProductFromCart, ResponseCart } from '@automattic/shopping-cart';

/**
 * Removes a product from the cart, and leaves checkout through the host's
 * `onLeave` when that empties the cart. `CheckoutMain` calls this above its own
 * `CheckoutHostProvider`, so it takes `onLeave` rather than reading it from
 * `useCheckoutLeave()`.
 */
export default function useRemoveFromCartAndRedirect(
	cartKey: CartKey,
	onLeave: ( request: CheckoutLeaveRequest ) => void
): {
	isRemovingProductFromCart: boolean;
	removeProductFromCartAndMaybeRedirect: RemoveProductFromCart;
} {
	const { removeProductFromCart } = useShoppingCart( cartKey );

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
	const removeProductFromCartAndMaybeRedirect = useCallback(
		( uuid: string ) => {
			setIsRemovingFromCart( true );
			return removeProductFromCart( uuid )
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
		[ redirectDueToEmptyCart, removeProductFromCart ]
	);

	return {
		isRemovingProductFromCart,
		removeProductFromCartAndMaybeRedirect,
	};
}
