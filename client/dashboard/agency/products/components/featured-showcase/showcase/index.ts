// Named <drawing>-<maker>.svg. Only the drawings featured products and payment gateways use are kept.
import checkoutStripe from './checkout-stripe.svg';
import giftCardsWoo from './gift-cards-woo.svg';
import kitWoo from './kit-woo.svg';
import paymentNeutral from './payment-neutral.svg';
import paymentWoo from './payment-woo.svg';
import paymentsWoo from './payments-woo.svg';
import pointsWoo from './points-woo.svg';
import ratesWoo from './rates-woo.svg';
import trackingWoo from './tracking-woo.svg';

export const PRODUCT_IMAGES: Record< string, string > = {
	'checkout-stripe': checkoutStripe,
	'gift-cards-woo': giftCardsWoo,
	'kit-woo': kitWoo,
	'payment-neutral': paymentNeutral,
	'payment-woo': paymentWoo,
	'payments-woo': paymentsWoo,
	'points-woo': pointsWoo,
	'rates-woo': ratesWoo,
	'tracking-woo': trackingWoo,
};
