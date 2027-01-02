import { __ } from '@wordpress/i18n';
import { STRIPE_PRODUCT_SLUG, WOOPAYMENTS_PRODUCT_SLUG } from './product-slugs';

const getWooPaymentsCardCopy = () => ( {
	title: __( 'Revenue share available' ),
	description: __(
		'Accept credit/debit cards and local payment options with no setup or monthly fees. Earn revenue share on transactions from your clients’ sites within Automattic for Agencies.'
	),
} );

const getStripeCardCopy = () => ( {
	title: __( 'Revenue share available' ),
	description: __(
		'The official Stripe extension for WooCommerce, for clients who already use Stripe or can’t use WooPayments. Earn revenue share on transactions from your clients’ sites within Automattic for Agencies.'
	),
} );

/** The copy of a payment gateway that earns revenue share, or undefined for any other product. */
export function getRevenueShareCardCopy( productSlug: string ) {
	switch ( productSlug ) {
		case WOOPAYMENTS_PRODUCT_SLUG:
			return getWooPaymentsCardCopy();
		case STRIPE_PRODUCT_SLUG:
			return getStripeCardCopy();
	}
}

export function getCartActionLabel(
	isReferralMode: boolean,
	inCart: boolean,
	opensCart: boolean
): string {
	if ( isReferralMode ) {
		return inCart ? __( 'Added to referral' ) : __( 'Add to referral' );
	}
	if ( inCart && opensCart ) {
		return __( 'View in cart' );
	}
	return inCart ? __( 'Added to cart' ) : __( 'Add to cart' );
}
