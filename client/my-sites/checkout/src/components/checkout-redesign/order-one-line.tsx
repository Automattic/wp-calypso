import { isDomainProduct } from '@automattic/calypso-products';
import { useLocale } from '@automattic/i18n-utils';
import { useShoppingCart } from '@automattic/shopping-cart';
import { useCheckoutCartKey } from 'calypso/my-sites/checkout/src/hooks/use-checkout-host';

/**
 * Phone only: under the folded summary, what's in the order in one line
 * ("WordPress.com Personal and example.com"), so the fold says what you're
 * buying, not just the total.
 */
export function OrderOneLine() {
	const locale = useLocale();
	const cartKey = useCheckoutCartKey();
	const { responseCart } = useShoppingCart( cartKey );
	const names = responseCart.products.map( ( product ) =>
		isDomainProduct( product ) ? product.meta : product.product_name
	);
	if ( ! names.length ) {
		return null;
	}
	return (
		<p className="checkout-redesign-order-line">
			{ new Intl.ListFormat( locale, { type: 'conjunction' } ).format( names ) }
		</p>
	);
}
