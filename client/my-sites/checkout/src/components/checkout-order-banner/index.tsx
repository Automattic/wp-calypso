import { useShoppingCart } from '@automattic/shopping-cart';
import { GiftingCheckoutBanner } from 'calypso/my-sites/checkout/src/components/checkout-order-banner/gifting-checkout-banner';
import {
	useCheckoutCartKey,
	useIsGiftCheckout,
} from 'calypso/my-sites/checkout/src/hooks/use-checkout-host';

export function CheckoutOrderBanner() {
	const cartKey = useCheckoutCartKey();
	const { responseCart } = useShoppingCart( cartKey );
	const giftSiteSlug = responseCart.gift_details?.receiver_blog_slug ?? '';
	// Ask the host instead of using responseCart.is_gift_purchase because it visually loads the banner faster.
	const isGiftCheckout = useIsGiftCheckout();

	if ( isGiftCheckout ) {
		return <GiftingCheckoutBanner siteSlug={ giftSiteSlug } />;
	}
	return null;
}
