import { AmexLogo, MastercardLogo, VisaLogo } from '@automattic/wpcom-checkout';
import { Icon } from '@wordpress/components';
import { lock } from '@wordpress/icons';
import { useTranslate } from 'i18n-calypso';

/** "Secure and encrypted" beside the card number's label (Variant 1). */
export function CardSecureNote() {
	const translate = useTranslate();
	return (
		<span className="checkout-redesign-card-secure">
			<Icon icon={ lock } size={ 14 } />
			{ translate( 'Secure and encrypted' ) }
		</span>
	);
}

/** The card brands at the right of the card number field (Variant 1). */
export function CardBrandLogos() {
	return (
		<span className="checkout-redesign-card-brands" aria-hidden>
			<VisaLogo />
			<MastercardLogo />
			<AmexLogo />
		</span>
	);
}
