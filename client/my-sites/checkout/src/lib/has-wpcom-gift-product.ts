import type { ResponseCart } from '@automattic/shopping-cart';

export function hasWpcomGiftProduct( responseCart: Pick< ResponseCart, 'products' > ): boolean {
	return responseCart.products.some( ( product ) => product.extra.isWpcomGiftSitelessCheckout );
}
