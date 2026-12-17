import { useCheckoutCartKey } from 'calypso/my-sites/checkout/src/hooks/use-checkout-host';
import { useCheckoutRedesignIdeas } from './ideas-context';
import { getSignupPlan } from './signup-plans';
import type { ResponseCartProduct } from '@automattic/shopping-cart';

/** What an item renews at for one term, as the cart's own line item has it. */
export function getCartRenewalCost( product: ResponseCartProduct ) {
	return product.item_original_cost_integer;
}

/**
 * What an item renews at, for a logged-out cart. A new account's first term is
 * at an introductory price, but a logged-out cart leaves that offer out of the
 * line item, whose original cost is then the introductory price ($99 for three
 * years of Personal, which renews at $126). The plan's terms in the same cart
 * do have the regular price, and the plan card shows that one.
 */
export function getLoggedOutRenewalCost( product: ResponseCartProduct ) {
	const term =
		getSignupPlan( product.product_slug ) && ! product.is_renewal
			? product.product_variants?.find( ( { product_id } ) => product_id === product.product_id )
			: undefined;
	return term?.price_before_discounts_integer ?? getCartRenewalCost( product );
}

/** How this checkout reads what an item renews at. */
export function useRenewalCost() {
	const { isSignup } = useCheckoutRedesignIdeas();
	const isSiteCart = typeof useCheckoutCartKey() === 'number';
	return isSignup && ! isSiteCart ? getLoggedOutRenewalCost : getCartRenewalCost;
}
