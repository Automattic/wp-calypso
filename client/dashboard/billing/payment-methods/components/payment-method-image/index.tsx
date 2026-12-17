import creditCardAmexImage from './cc-amex.svg';
import creditCardCartesBancairesImage from './cc-cb.svg';
import creditCardDinersImage from './cc-diners.svg';
import creditCardDiscoverImage from './cc-discover.svg';
import creditCardJCBImage from './cc-jcb.svg';
import creditCardMastercardImage from './cc-mastercard.svg';
import creditCardPlaceholderImage from './cc-placeholder.svg';
import creditCardUnionPayImage from './cc-unionpay.svg';
import creditCardVisaImage from './cc-visa.svg';
import payPalImage from './paypal.svg';
import upiImage from './upi.svg';

import './style.scss';

export type PaymentMethodType =
	| 'amex'
	| 'cb'
	| 'diners'
	| 'discover'
	| 'jcb'
	| 'mastercard'
	| 'unionpay'
	| 'visa'
	| 'paypal'
	| 'upi';

export function getPaymentMethodImageURL( paymentMethodType: string ): string {
	if ( paymentMethodType.startsWith( 'paypal' ) ) {
		return payPalImage;
	}
	switch ( paymentMethodType as PaymentMethodType ) {
		case 'amex':
			return creditCardAmexImage;
		case 'cb':
			return creditCardCartesBancairesImage;
		case 'diners':
			return creditCardDinersImage;
		case 'discover':
			return creditCardDiscoverImage;
		case 'jcb':
			return creditCardJCBImage;
		case 'mastercard':
			return creditCardMastercardImage;
		case 'unionpay':
			return creditCardUnionPayImage;
		case 'visa':
			return creditCardVisaImage;
		case 'paypal':
			return payPalImage;
		case 'upi':
			return upiImage;
		default:
			return creditCardPlaceholderImage;
	}
}

export function PaymentMethodImage( { paymentMethodType }: { paymentMethodType: string } ) {
	return (
		<img
			className="payment-method-image"
			alt={ paymentMethodType }
			src={ getPaymentMethodImageURL( paymentMethodType ) }
			width={ 30 }
			height={ 19 }
		/>
	);
}
