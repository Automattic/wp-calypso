import { useLocale } from '@automattic/i18n-utils';
import { useShoppingCart } from '@automattic/shopping-cart';
import { PaymentLogo } from '@automattic/wpcom-checkout';
import { useTranslate } from 'i18n-calypso';
import { TaxInfoArea } from 'calypso/my-sites/checkout/src/components/payment-method-tax-info';
import { useCheckoutCartKey } from 'calypso/my-sites/checkout/src/hooks/use-checkout-host';
import { existingCardPrefix } from 'calypso/my-sites/checkout/src/hooks/use-create-payment-methods/use-create-existing-cards';
import { useStoredPaymentMethods } from 'calypso/my-sites/checkout/src/hooks/use-stored-payment-methods';
import type { StoredPaymentMethodCard } from '@automattic/api-core';
import type { PaymentMethod } from '@automattic/composite-checkout';
import type { ReactNode } from 'react';

const BRAND_NAMES: Record< string, string > = {
	visa: 'Visa',
	mastercard: 'Mastercard',
	amex: 'American Express',
	american_express: 'American Express',
	discover: 'Discover',
	jcb: 'JCB',
	diners: 'Diners Club',
	unionpay: 'UnionPay',
	cartes_bancaires: 'Cartes Bancaires',
};

// PaymentLogo knows Amex as "amex"; stored cards can say "american_express".
const LOGO_BRANDS: Record< string, string > = { american_express: 'amex' };

/**
 * A saved card's tile: "Visa ending in 4242" with the brand's mark after it,
 * the name on it and when it expires, then where it's billed. Read from the
 * stored cards checkout has already loaded; anything else keeps its label.
 */
export function SavedCardContent( { method }: { method: PaymentMethod } ): ReactNode {
	const translate = useTranslate();
	const locale = useLocale();
	const card = useStoredCard( method );
	if ( ! card ) {
		return <span className="checkout-redesign-payment-tabs__label">{ method.label }</span>;
	}

	const brandKey = ( card.display_brand || card.card_type || '' ).toLowerCase();
	const brandName =
		BRAND_NAMES[ brandKey ] ?? brandKey.charAt( 0 ).toUpperCase() + brandKey.slice( 1 );
	const expires =
		card.card_expiry_month && card.card_expiry_year
			? `${ card.card_expiry_month.padStart( 2, '0' ) }/${ card.card_expiry_year.slice( -2 ) }`
			: new Date( card.expiry ).toLocaleDateString( 'en-US', {
					month: '2-digit',
					year: '2-digit',
				} );

	const { postal_code: postalCode, country_code: countryCode } = card.tax_location ?? {};
	let country = countryCode;
	try {
		country = countryCode
			? new Intl.DisplayNames( [ locale ], { type: 'region' } ).of( countryCode )
			: undefined;
	} catch {
		// An unknown code shows as it is.
	}
	const billing = [ postalCode, country ].filter( Boolean ).join( ', ' );

	return (
		<span className="checkout-redesign-saved-card">
			<span className="checkout-redesign-saved-card__text">
				<span className="checkout-redesign-saved-card__title-row">
					<span className="checkout-redesign-saved-card__title">
						{ translate( '%(brand)s ending in %(last4)s', {
							args: { brand: brandName, last4: card.card_last_4 },
						} ) }
					</span>
					<span className="checkout-redesign-saved-card__mark">
						<PaymentLogo brand={ LOGO_BRANDS[ brandKey ] ?? brandKey } isSummary />
					</span>
				</span>
				<span>
					{ translate( '%(name)s, expires %(date)s', {
						args: { name: card.name, date: expires },
					} ) }
				</span>
				{ billing && (
					<span className="checkout-redesign-saved-card__billing">
						{ translate( 'Billing: %(place)s', { args: { place: billing } } ) }
					</span>
				) }
			</span>
		</span>
	);
}

/** The stored card a saved-card payment method stands for, from checkout's own query. */
function useStoredCard( method: PaymentMethod ): StoredPaymentMethodCard | undefined {
	const cartKey = useCheckoutCartKey();
	const { responseCart } = useShoppingCart( cartKey );
	const { paymentMethods } = useStoredPaymentMethods( {
		type: 'all',
		isForBusiness: responseCart.tax?.location?.is_for_business ?? false,
	} );
	const card = paymentMethods.find(
		( stored ) => `${ existingCardPrefix }${ stored.stored_details_id }` === method.id
	);
	return card && 'card_last_4' in card ? card : undefined;
}

/**
 * The design's "Edit" on a saved card's billing line: Calypso's billing editor
 * (TaxInfoArea) as a link. It sits beside the card's tile, not in it, since
 * the tile is itself a button.
 */
export function SavedCardEdit( { method }: { method: PaymentMethod } ) {
	const card = useStoredCard( method );
	if ( ! card ) {
		return null;
	}
	return (
		<div className="checkout-redesign-saved-card__edit">
			<TaxInfoArea
				isEditLink
				last4={ card.card_last_4 }
				brand={ card.card_type }
				storedDetailsId={ card.stored_details_id }
				paymentPartnerProcessorId={ card.payment_partner }
			/>
		</div>
	);
}
